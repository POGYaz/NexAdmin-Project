import { NextRequest, NextResponse } from 'next/server';
import { and, ne, eq, or, ilike, asc, desc, lt, gt, count, SQL } from 'drizzle-orm';
import { hash } from 'bcryptjs';
import { Resend } from 'resend';
import { auth } from '@/lib/auth';
import { db } from '@/lib/db';
import { users, roles } from '@/lib/db/schema';
import { createUserSchema, userListQuerySchema } from '@/lib/validations/user';
import { logAction } from '@/lib/audit';
import { hasPermission, canAssignPermissions } from '@/lib/permissions';
import type { Permission } from '@/lib/validations/role';

const resend = new Resend(process.env.RESEND_API_KEY);

const BCRYPT_ROUNDS = 12;

// ─── Helpers ───────────────────────────────────────────

function getIp(req: NextRequest): string | null {
  return req.headers.get('x-forwarded-for')?.split(',')[0].trim() ?? null;
}

function encodeCursor(row: { createdAt: Date; id: string }): string {
  return Buffer.from(
    JSON.stringify({ created_at: row.createdAt.toISOString(), id: row.id }),
  ).toString('base64url');
}

function decodeCursor(cursor: string): { created_at: string; id: string } | null {
  try {
    const parsed = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf-8'));
    if (parsed.created_at && parsed.id) return parsed;
    return null;
  } catch {
    return null;
  }
}

// ─── GET /api/users ────────────────────────────────────
// FR-USER-02: cursor-paginated, ILIKE search on name/email

export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json(
      { success: false, error: { code: 'UNAUTHORIZED', message: 'Authentication required' } },
      { status: 401 },
    );
  }

  if (!hasPermission(session.user.permissions, 'users.read')) {
    return NextResponse.json(
      { success: false, error: { code: 'FORBIDDEN', message: 'Missing permission: users.read' } },
      { status: 403 },
    );
  }

  const params = Object.fromEntries(req.nextUrl.searchParams);
  const parsed = userListQuerySchema.safeParse(params);
  if (!parsed.success) {
    return NextResponse.json(
      { success: false, error: { code: 'VALIDATION_ERROR', message: 'Invalid query parameters', details: parsed.error.flatten() } },
      { status: 400 },
    );
  }

  const { cursor, limit, sort, order, search, status } = parsed.data;

  const conditions: SQL[] = [ne(users.status, 'deleted')];

  if (status) {
    conditions.push(eq(users.status, status));
  }

  if (search) {
    const pattern = `%${search}%`;
    conditions.push(or(ilike(users.name, pattern), ilike(users.email, pattern))!);
  }

  if (cursor) {
    const cursorObj = decodeCursor(cursor);
    if (cursorObj) {
      const cursorDate = new Date(cursorObj.created_at);
      if (order === 'desc') {
        conditions.push(
          or(
            lt(users.createdAt, cursorDate),
            and(eq(users.createdAt, cursorDate), lt(users.id, cursorObj.id))!,
          )!,
        );
      } else {
        conditions.push(
          or(
            gt(users.createdAt, cursorDate),
            and(eq(users.createdAt, cursorDate), gt(users.id, cursorObj.id))!,
          )!,
        );
      }
    }
  }

  const sortColumn = sort === 'name' ? users.name : sort === 'email' ? users.email : users.createdAt;
  const orderFn = order === 'asc' ? asc : desc;

  const rows = await db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      avatarUrl: users.avatarUrl,
      roleId: users.roleId,
      department: users.department,
      status: users.status,
      lastLoginAt: users.lastLoginAt,
      createdAt: users.createdAt,
      roleName: roles.name,
    })
    .from(users)
    .leftJoin(roles, eq(users.roleId, roles.id))
    .where(and(...conditions))
    .orderBy(orderFn(sortColumn), orderFn(users.id))
    .limit(limit + 1);

  const hasMore = rows.length > limit;
  const data = hasMore ? rows.slice(0, limit) : rows;
  const nextCursor = hasMore && data.length > 0
    ? encodeCursor(data[data.length - 1])
    : null;

  const [totalResult] = await db
    .select({ value: count() })
    .from(users)
    .where(and(...conditions.filter((_, i) => {
      // Exclude cursor condition from total count (last condition if cursor was set)
      if (cursor) return i < conditions.length - 1;
      return true;
    })));

  return NextResponse.json({
    success: true,
    data,
    meta: {
      next_cursor: nextCursor,
      has_more: hasMore,
      total: totalResult?.value ?? 0,
    },
  });
}

// ─── POST /api/users ───────────────────────────────────
// FR-USER-01: create user, Zod-validated, bcrypt, audit, invite email

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json(
      { success: false, error: { code: 'UNAUTHORIZED', message: 'Authentication required' } },
      { status: 401 },
    );
  }

  if (!hasPermission(session.user.permissions, 'users.create')) {
    return NextResponse.json(
      { success: false, error: { code: 'FORBIDDEN', message: 'Missing permission: users.create' } },
      { status: 403 },
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { success: false, error: { code: 'VALIDATION_ERROR', message: 'Invalid JSON body' } },
      { status: 400 },
    );
  }

  const parsed = createUserSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { success: false, error: { code: 'VALIDATION_ERROR', message: 'Invalid input', details: parsed.error.flatten() } },
      { status: 400 },
    );
  }

  const { name, email, password, roleId, department } = parsed.data;

  // Verify role exists and check escalation
  const [targetRole] = await db
    .select({ id: roles.id, name: roles.name, permissions: roles.permissions })
    .from(roles)
    .where(eq(roles.id, roleId))
    .limit(1);

  if (!targetRole) {
    return NextResponse.json(
      { success: false, error: { code: 'NOT_FOUND', message: 'Role not found' } },
      { status: 404 },
    );
  }

  // FR-RBAC-05: prevent assigning a role with more permissions than the actor has
  if (!canAssignPermissions(session.user.permissions, targetRole.permissions as Permission[])) {
    return NextResponse.json(
      { success: false, error: { code: 'FORBIDDEN', message: 'Cannot assign role with permissions you do not have' } },
      { status: 403 },
    );
  }

  // Check email uniqueness among non-deleted users
  const [existing] = await db
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.email, email), ne(users.status, 'deleted')))
    .limit(1);

  if (existing) {
    return NextResponse.json(
      { success: false, error: { code: 'CONFLICT', message: 'Email already exists' } },
      { status: 409 },
    );
  }

  const passwordHash = await hash(password, BCRYPT_ROUNDS);

  const [newUser] = await db
    .insert(users)
    .values({
      name,
      email,
      passwordHash,
      roleId,
      department: department ?? null,
    })
    .returning({
      id: users.id,
      name: users.name,
      email: users.email,
      avatarUrl: users.avatarUrl,
      roleId: users.roleId,
      department: users.department,
      status: users.status,
      createdAt: users.createdAt,
    });

  // Audit log
  await logAction({
    action: 'user.create',
    actorId: session.user.id,
    actorEmail: session.user.email,
    targetId: newUser.id,
    details: { user_id: newUser.id, email: newUser.email, role: targetRole.name },
    ipAddress: getIp(req),
  });

  // FR-USER-06: send invitation email via Resend (best-effort, don't block response)
  if (process.env.RESEND_API_KEY) {
    resend.emails
      .send({
        from: process.env.EMAIL_FROM ?? 'NexAdmin <noreply@nexadmin.app>',
        to: email,
        subject: 'Welcome to NexAdmin',
        html: `
          <h2>Welcome to NexAdmin, ${name}!</h2>
          <p>An account has been created for you.</p>
          <p>You can sign in at <a href="${process.env.NEXTAUTH_URL}/login">${process.env.NEXTAUTH_URL}/login</a></p>
          <p>Please contact your administrator for your initial password.</p>
        `,
      })
      .catch(() => {
        // Invitation email is best-effort (FR-USER-06 is "Should" priority)
      });
  }

  return NextResponse.json(
    { success: true, data: { ...newUser, roleName: targetRole.name } },
    { status: 201 },
  );
}
