import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { auth } from '@/lib/auth';
import { db } from '@/lib/db';
import { settings } from '@/lib/db/schema';
import { logAction } from '@/lib/audit';
import { hasPermission } from '@/lib/permissions';

type RouteContext = { params: Promise<{ key: string }> };

function getIp(req: NextRequest): string | null {
  return req.headers.get('x-forwarded-for')?.split(',')[0].trim() ?? null;
}

const updateSettingSchema = z.object({
  value: z.unknown(),
});

// ─── PATCH /api/settings/:key ──────────────────────────
// SRS 7.6: Update a setting value

export async function PATCH(req: NextRequest, ctx: RouteContext) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json(
      { success: false, error: { code: 'UNAUTHORIZED', message: 'Authentication required' } },
      { status: 401 },
    );
  }

  if (!hasPermission(session.user.permissions, 'settings.manage')) {
    return NextResponse.json(
      { success: false, error: { code: 'FORBIDDEN', message: 'Missing permission: settings.manage' } },
      { status: 403 },
    );
  }

  const { key } = await ctx.params;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { success: false, error: { code: 'VALIDATION_ERROR', message: 'Invalid JSON body' } },
      { status: 400 },
    );
  }

  const parsed = updateSettingSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { success: false, error: { code: 'VALIDATION_ERROR', message: 'Invalid input', details: parsed.error.flatten() } },
      { status: 400 },
    );
  }

  const [existing] = await db
    .select({ id: settings.id, value: settings.value })
    .from(settings)
    .where(eq(settings.key, key))
    .limit(1);

  if (!existing) {
    return NextResponse.json(
      { success: false, error: { code: 'NOT_FOUND', message: 'Setting not found' } },
      { status: 404 },
    );
  }

  const oldValue = existing.value;
  const newValue = parsed.data.value;

  const [updated] = await db
    .update(settings)
    .set({
      value: newValue,
      updatedBy: session.user.id,
    })
    .where(eq(settings.key, key))
    .returning();

  await logAction({
    action: 'settings.update',
    actorId: session.user.id,
    actorEmail: session.user.email,
    targetId: existing.id,
    details: { key, old_value: oldValue, new_value: newValue },
    ipAddress: getIp(req),
  });

  return NextResponse.json({ success: true, data: updated });
}
