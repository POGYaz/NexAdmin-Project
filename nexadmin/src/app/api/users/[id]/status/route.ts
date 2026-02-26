import { NextRequest, NextResponse } from 'next/server';
import { and, eq, ne } from 'drizzle-orm';
import { auth } from '@/lib/auth';
import { db } from '@/lib/db';
import { users } from '@/lib/db/schema';
import { updateUserStatusSchema } from '@/lib/validations/user';
import { logAction } from '@/lib/audit';
import { hasPermission, canManagerEditUser } from '@/lib/permissions';

type RouteContext = { params: Promise<{ id: string }> };

function getIp(req: NextRequest): string | null {
  return req.headers.get('x-forwarded-for')?.split(',')[0].trim() ?? null;
}

// ─── PATCH /api/users/:id/status ───────────────────────
// FR-USER-04: suspend or activate user
// FR-USER-10 / SRS 2.4: Manager department scoping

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

  if (id === session.user.id) {
    return NextResponse.json(
      { success: false, error: { code: 'FORBIDDEN', message: 'Cannot change your own status' } },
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

  const parsed = updateUserStatusSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { success: false, error: { code: 'VALIDATION_ERROR', message: 'Invalid input', details: parsed.error.flatten() } },
      { status: 400 },
    );
  }

  const { status } = parsed.data;

  const [target] = await db
    .select({
      id: users.id,
      email: users.email,
      status: users.status,
      department: users.department,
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

  if (target.status === status) {
    return NextResponse.json(
      { success: false, error: { code: 'CONFLICT', message: `User is already ${status}` } },
      { status: 409 },
    );
  }

  // SRS 2.4: Manager department scoping
  if (!canManagerEditUser({
    actorRole: session.user.role,
    actorDepartment: session.user.department,
    targetDepartment: target.department,
  })) {
    return NextResponse.json(
      { success: false, error: { code: 'FORBIDDEN', message: 'Managers can only change status of users in their own department' } },
      { status: 403 },
    );
  }

  await db
    .update(users)
    .set({ status })
    .where(eq(users.id, id));

  const action = status === 'suspended' ? 'user.suspend' as const : 'user.activate' as const;

  if (action === 'user.suspend') {
    await logAction({
      action: 'user.suspend',
      actorId: session.user.id,
      actorEmail: session.user.email,
      targetId: id,
      details: { email: target.email },
      ipAddress: getIp(req),
    });
  } else {
    await logAction({
      action: 'user.activate',
      actorId: session.user.id,
      actorEmail: session.user.email,
      targetId: id,
      details: { email: target.email },
      ipAddress: getIp(req),
    });
  }

  return NextResponse.json({
    success: true,
    data: { id, status },
  });
}
