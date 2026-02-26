import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { auth } from '@/lib/auth';
import { db } from '@/lib/db';
import { roles } from '@/lib/db/schema';
import { updateRoleSchema } from '@/lib/validations/role';
import { logAction } from '@/lib/audit';
import { hasPermission, canAssignPermissions } from '@/lib/permissions';
import type { Permission } from '@/lib/validations/role';
import type { FieldChange } from '@/lib/audit';

type RouteContext = { params: Promise<{ id: string }> };

function getIp(req: NextRequest): string | null {
  return req.headers.get('x-forwarded-for')?.split(',')[0].trim() ?? null;
}

// ─── GET /api/roles/:id ────────────────────────────────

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

  const [role] = await db
    .select()
    .from(roles)
    .where(eq(roles.id, id))
    .limit(1);

  if (!role) {
    return NextResponse.json(
      { success: false, error: { code: 'NOT_FOUND', message: 'Role not found' } },
      { status: 404 },
    );
  }

  return NextResponse.json({ success: true, data: role });
}

// ─── PATCH /api/roles/:id ──────────────────────────────

export async function PATCH(req: NextRequest, ctx: RouteContext) {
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

  const parsed = updateRoleSchema.safeParse(body);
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

  const [target] = await db
    .select()
    .from(roles)
    .where(eq(roles.id, id))
    .limit(1);

  if (!target) {
    return NextResponse.json(
      { success: false, error: { code: 'NOT_FOUND', message: 'Role not found' } },
      { status: 404 },
    );
  }

  // FR-RBAC-05: cannot set permissions the actor doesn't have
  if (updates.permissions) {
    if (!canAssignPermissions(session.user.permissions, updates.permissions as Permission[])) {
      return NextResponse.json(
        { success: false, error: { code: 'FORBIDDEN', message: 'Cannot assign permissions you do not have' } },
        { status: 403 },
      );
    }
  }

  // Check name uniqueness if changing
  if (updates.name && updates.name !== target.name) {
    const [existing] = await db
      .select({ id: roles.id })
      .from(roles)
      .where(eq(roles.name, updates.name))
      .limit(1);

    if (existing) {
      return NextResponse.json(
        { success: false, error: { code: 'CONFLICT', message: 'Role name already exists' } },
        { status: 409 },
      );
    }
  }

  const changes: Record<string, FieldChange> = {};
  if (updates.name !== undefined && updates.name !== target.name) {
    changes.name = { old: target.name, new: updates.name };
  }
  if (updates.description !== undefined && updates.description !== target.description) {
    changes.description = { old: target.description, new: updates.description ?? null };
  }
  if (updates.permissions !== undefined) {
    const oldPerms = JSON.stringify(target.permissions);
    const newPerms = JSON.stringify(updates.permissions);
    if (oldPerms !== newPerms) {
      changes.permissions = { old: target.permissions, new: updates.permissions };
    }
  }

  const setValues: Record<string, unknown> = {};
  if (updates.name !== undefined) setValues.name = updates.name;
  if (updates.description !== undefined) setValues.description = updates.description ?? null;
  if (updates.permissions !== undefined) setValues.permissions = updates.permissions;

  const [updated] = await db
    .update(roles)
    .set(setValues)
    .where(eq(roles.id, id))
    .returning();

  if (Object.keys(changes).length > 0) {
    await logAction({
      action: 'role.update',
      actorId: session.user.id,
      actorEmail: session.user.email,
      targetId: id,
      details: { changes },
      ipAddress: getIp(req),
    });
  }

  return NextResponse.json({ success: true, data: updated });
}

// ─── DELETE /api/roles/:id ─────────────────────────────
// FR-RBAC-01: system roles (is_system=true) cannot be deleted

export async function DELETE(req: NextRequest, ctx: RouteContext) {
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

  const { id } = await ctx.params;

  const [target] = await db
    .select({ id: roles.id, name: roles.name, isSystem: roles.isSystem })
    .from(roles)
    .where(eq(roles.id, id))
    .limit(1);

  if (!target) {
    return NextResponse.json(
      { success: false, error: { code: 'NOT_FOUND', message: 'Role not found' } },
      { status: 404 },
    );
  }

  if (target.isSystem) {
    return NextResponse.json(
      { success: false, error: { code: 'FORBIDDEN', message: 'System roles cannot be deleted' } },
      { status: 403 },
    );
  }

  await db.delete(roles).where(eq(roles.id, id));

  await logAction({
    action: 'role.delete',
    actorId: session.user.id,
    actorEmail: session.user.email,
    targetId: id,
    details: { role_name: target.name },
    ipAddress: getIp(req),
  });

  return NextResponse.json({ success: true, data: { id } });
}
