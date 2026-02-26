import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { auth } from '@/lib/auth';
import { db } from '@/lib/db';
import { roles } from '@/lib/db/schema';
import { createRoleSchema } from '@/lib/validations/role';
import { logAction } from '@/lib/audit';
import { hasPermission, canAssignPermissions } from '@/lib/permissions';
import type { Permission } from '@/lib/validations/role';

function getIp(req: NextRequest): string | null {
  return req.headers.get('x-forwarded-for')?.split(',')[0].trim() ?? null;
}

// ─── GET /api/roles ────────────────────────────────────
// SRS 7.3: List all roles with permissions (uses users.read permission)

export async function GET() {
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

  const data = await db
    .select({
      id: roles.id,
      name: roles.name,
      description: roles.description,
      permissions: roles.permissions,
      isSystem: roles.isSystem,
      createdAt: roles.createdAt,
      updatedAt: roles.updatedAt,
    })
    .from(roles)
    .orderBy(roles.name);

  return NextResponse.json({ success: true, data });
}

// ─── POST /api/roles ───────────────────────────────────
// SRS 7.3: Create custom role (requires roles.manage)

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json(
      { success: false, error: { code: 'UNAUTHORIZED', message: 'Authentication required' } },
      { status: 401 },
    );
  }

  if (!hasPermission(session.user.permissions, 'roles.manage')) {
    return NextResponse.json(
      { success: false, error: { code: 'FORBIDDEN', message: 'Missing permission: roles.manage' } },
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

  const parsed = createRoleSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { success: false, error: { code: 'VALIDATION_ERROR', message: 'Invalid input', details: parsed.error.flatten() } },
      { status: 400 },
    );
  }

  const { name, description, permissions } = parsed.data;

  // FR-RBAC-05: cannot create a role with permissions the actor doesn't have
  if (!canAssignPermissions(session.user.permissions, permissions as Permission[])) {
    return NextResponse.json(
      { success: false, error: { code: 'FORBIDDEN', message: 'Cannot assign permissions you do not have' } },
      { status: 403 },
    );
  }

  // Check name uniqueness
  const [existing] = await db
    .select({ id: roles.id })
    .from(roles)
    .where(eq(roles.name, name))
    .limit(1);

  if (existing) {
    return NextResponse.json(
      { success: false, error: { code: 'CONFLICT', message: 'Role name already exists' } },
      { status: 409 },
    );
  }

  const [newRole] = await db
    .insert(roles)
    .values({
      name,
      description: description ?? null,
      permissions,
      isSystem: false,
    })
    .returning();

  await logAction({
    action: 'role.create',
    actorId: session.user.id,
    actorEmail: session.user.email,
    targetId: newRole.id,
    details: { role_name: name, permissions },
    ipAddress: getIp(req),
  });

  return NextResponse.json({ success: true, data: newRole }, { status: 201 });
}
