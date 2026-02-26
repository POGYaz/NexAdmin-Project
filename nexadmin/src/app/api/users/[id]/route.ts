import { NextRequest, NextResponse } from 'next/server';
import { and, eq, ne, count } from 'drizzle-orm';
import { auth } from '@/lib/auth';
import { db } from '@/lib/db';
import { users, roles } from '@/lib/db/schema';
import { updateUserSchema } from '@/lib/validations/user';
import { logAction } from '@/lib/audit';
import { hasPermission, canManagerEditUser, canAssignPermissions } from '@/lib/permissions';
import type { Permission } from '@/lib/validations/role';
import type { FieldChange } from '@/lib/audit';

type RouteContext = { params: Promise<{ id: string }> };

function getIp(req: NextRequest): string | null {
  return req.headers.get('x-forwarded-for')?.split(',')[0].trim() ?? null;
}

// ─── GET /api/users/:id ────────────────────────────────

export async function GET(req: NextRequest, ctx: RouteContext) {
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

  const { id } = await ctx.params;

  const [user] = await db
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
      updatedAt: users.updatedAt,
      roleName: roles.name,
      rolePermissions: roles.permissions,
    })
    .from(users)
    .leftJoin(roles, eq(users.roleId, roles.id))
    .where(and(eq(users.id, id), ne(users.status, 'deleted')))
    .limit(1);

  if (!user) {
    return NextResponse.json(
      { success: false, error: { code: 'NOT_FOUND', message: 'User not found' } },
      { status: 404 },
    );
  }

  return NextResponse.json({ success: true, data: user });
}

// ─── PATCH /api/users/:id ──────────────────────────────
// FR-USER-03, FR-USER-10: Manager scoping on PATCH

export async function PATCH(req: NextRequest, ctx: RouteContext) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json(
      { success: false, error: { code: 'UNAUTHORIZED', message: 'Authentication required' } },
      { status: 401 },
    );
  }

  if (!hasPermission(session.user.permissions, 'users.update')) {
    return NextResponse.json(
      { success: false, error: { code: 'FORBIDDEN', message: 'Missing permission: users.update' } },
      { status: 403 },
    );
  }

  const { id } = await ctx.params;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { success: false, error: { code: 'VALIDATION_ERROR', message: 'Invalid JSON body' } },
      { status: 400 },
    );
  }

  const parsed = updateUserSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { success: false, error: { code: 'VALIDATION_ERROR', message: 'Invalid input', details: parsed.error.flatten() } },
      { status: 400 },
    );
  }

  const updates = parsed.data;
  if (Object.keys(updates).length === 0) {
    return NextResponse.json(
      { success: false, error: { code: 'VALIDATION_ERROR', message: 'No fields to update' } },
      { status: 400 },
    );
  }

  // Fetch target user
  const [target] = await db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      roleId: users.roleId,
      department: users.department,
      status: users.status,
    })
    .from(users)
    .where(and(eq(users.id, id), ne(users.status, 'deleted')))
    .limit(1);

  if (!target) {
    return NextResponse.json(
      { success: false, error: { code: 'NOT_FOUND', message: 'User not found' } },
      { status: 404 },
    );
  }

  // SRS 2.4: Manager department scoping
  if (!canManagerEditUser({
    actorRole: session.user.role,
    actorDepartment: session.user.department,
    targetDepartment: target.department,
  })) {
    return NextResponse.json(
      { success: false, error: { code: 'FORBIDDEN', message: 'Managers can only edit users in their own department' } },
      { status: 403 },
    );
  }

  // If changing role, verify it exists and check escalation
  if (updates.roleId) {
    const [newRole] = await db
      .select({ id: roles.id, permissions: roles.permissions })
      .from(roles)
      .where(eq(roles.id, updates.roleId))
      .limit(1);

    if (!newRole) {
      return NextResponse.json(
        { success: false, error: { code: 'NOT_FOUND', message: 'Role not found' } },
        { status: 404 },
      );
    }

    if (!canAssignPermissions(session.user.permissions, newRole.permissions as Permission[])) {
      return NextResponse.json(
        { success: false, error: { code: 'FORBIDDEN', message: 'Cannot assign role with permissions you do not have' } },
        { status: 403 },
      );
    }

    // FR-RBAC-06: prevent last Super Admin from being downgraded
    if (target.roleId !== updates.roleId) {
      const [currentRole] = await db
        .select({ name: roles.name })
        .from(roles)
        .where(eq(roles.id, target.roleId))
        .limit(1);

      if (currentRole?.name === 'Super Admin') {
        const [superAdminCount] = await db
          .select({ value: count() })
          .from(users)
          .innerJoin(roles, eq(users.roleId, roles.id))
          .where(and(eq(roles.name, 'Super Admin'), ne(users.status, 'deleted')));

        if ((superAdminCount?.value ?? 0) <= 1) {
          return NextResponse.json(
            { success: false, error: { code: 'FORBIDDEN', message: 'Cannot downgrade the last Super Admin' } },
            { status: 403 },
          );
        }
      }
    }
  }

  // If changing email, check uniqueness
  if (updates.email && updates.email !== target.email) {
    const [existing] = await db
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.email, updates.email), ne(users.status, 'deleted'), ne(users.id, id)))
      .limit(1);

    if (existing) {
      return NextResponse.json(
        { success: false, error: { code: 'CONFLICT', message: 'Email already exists' } },
        { status: 409 },
      );
    }
  }

  // Build change log
  const changes: Record<string, FieldChange> = {};
  if (updates.name !== undefined && updates.name !== target.name) {
    changes.name = { old: target.name, new: updates.name };
  }
  if (updates.email !== undefined && updates.email !== target.email) {
    changes.email = { old: target.email, new: updates.email };
  }
  if (updates.roleId !== undefined && updates.roleId !== target.roleId) {
    changes.role_id = { old: target.roleId, new: updates.roleId };
  }
  if (updates.department !== undefined && updates.department !== target.department) {
    changes.department = { old: target.department, new: updates.department ?? null };
  }

  const setValues: Record<string, unknown> = {};
  if (updates.name !== undefined) setValues.name = updates.name;
  if (updates.email !== undefined) setValues.email = updates.email;
  if (updates.roleId !== undefined) setValues.roleId = updates.roleId;
  if (updates.department !== undefined) setValues.department = updates.department ?? null;

  const [updated] = await db
    .update(users)
    .set(setValues)
    .where(eq(users.id, id))
    .returning({
      id: users.id,
      name: users.name,
      email: users.email,
      avatarUrl: users.avatarUrl,
      roleId: users.roleId,
      department: users.department,
      status: users.status,
      createdAt: users.createdAt,
      updatedAt: users.updatedAt,
    });

  if (Object.keys(changes).length > 0) {
    await logAction({
      action: 'user.update',
      actorId: session.user.id,
      actorEmail: session.user.email,
      targetId: id,
      details: { changes },
      ipAddress: getIp(req),
    });
  }

  return NextResponse.json({ success: true, data: updated });
}

// ─── DELETE /api/users/:id ─────────────────────────────
// FR-USER-05: soft-delete (set status='deleted')

export async function DELETE(req: NextRequest, ctx: RouteContext) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json(
      { success: false, error: { code: 'UNAUTHORIZED', message: 'Authentication required' } },
      { status: 401 },
    );
  }

  if (!hasPermission(session.user.permissions, 'users.delete')) {
    return NextResponse.json(
      { success: false, error: { code: 'FORBIDDEN', message: 'Missing permission: users.delete' } },
      { status: 403 },
    );
  }

  const { id } = await ctx.params;

  if (id === session.user.id) {
    return NextResponse.json(
      { success: false, error: { code: 'FORBIDDEN', message: 'Cannot delete your own account' } },
      { status: 403 },
    );
  }

  const [target] = await db
    .select({
      id: users.id,
      email: users.email,
      status: users.status,
      roleId: users.roleId,
    })
    .from(users)
    .where(and(eq(users.id, id), ne(users.status, 'deleted')))
    .limit(1);

  if (!target) {
    return NextResponse.json(
      { success: false, error: { code: 'NOT_FOUND', message: 'User not found' } },
      { status: 404 },
    );
  }

  // FR-RBAC-06: prevent deleting the last Super Admin
  const [targetRole] = await db
    .select({ name: roles.name })
    .from(roles)
    .where(eq(roles.id, target.roleId))
    .limit(1);

  if (targetRole?.name === 'Super Admin') {
    const [superAdminCount] = await db
      .select({ value: count() })
      .from(users)
      .innerJoin(roles, eq(users.roleId, roles.id))
      .where(and(eq(roles.name, 'Super Admin'), ne(users.status, 'deleted')));

    if ((superAdminCount?.value ?? 0) <= 1) {
      return NextResponse.json(
        { success: false, error: { code: 'FORBIDDEN', message: 'Cannot delete the last Super Admin' } },
        { status: 403 },
      );
    }
  }

  await db
    .update(users)
    .set({ status: 'deleted' })
    .where(eq(users.id, id));

  await logAction({
    action: 'user.delete',
    actorId: session.user.id,
    actorEmail: session.user.email,
    targetId: id,
    details: { email: target.email, was_status: target.status as 'active' | 'suspended' },
    ipAddress: getIp(req),
  });

  return NextResponse.json({ success: true, data: { id } });
}
