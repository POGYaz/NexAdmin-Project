import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { db } from '@/lib/db';
import { settings } from '@/lib/db/schema';
import { hasPermission } from '@/lib/permissions';

// ─── GET /api/settings ─────────────────────────────────
// SRS 7.6: Get all settings (requires settings.manage)

export async function GET() {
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

  const data = await db
    .select({
      id: settings.id,
      key: settings.key,
      value: settings.value,
      updatedBy: settings.updatedBy,
      updatedAt: settings.updatedAt,
    })
    .from(settings)
    .orderBy(settings.key);

  return NextResponse.json({ success: true, data });
}
