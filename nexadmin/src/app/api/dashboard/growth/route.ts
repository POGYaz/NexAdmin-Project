import { NextResponse } from 'next/server';
import { ne, gte, count, sql } from 'drizzle-orm';
import { auth } from '@/lib/auth';
import { db } from '@/lib/db';
import { users } from '@/lib/db/schema';
import { hasPermission } from '@/lib/permissions';

// ─── GET /api/dashboard/growth ─────────────────────────
// FR-DASH-02: User growth over the last 6 months

export async function GET() {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json(
      { success: false, error: { code: 'UNAUTHORIZED', message: 'Authentication required' } },
      { status: 401 },
    );
  }

  if (!hasPermission(session.user.permissions, 'dashboard.read')) {
    return NextResponse.json(
      { success: false, error: { code: 'FORBIDDEN', message: 'Missing permission: dashboard.read' } },
      { status: 403 },
    );
  }

  const sixMonthsAgo = new Date();
  sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);
  sixMonthsAgo.setDate(1);
  sixMonthsAgo.setHours(0, 0, 0, 0);

  const rows = await db
    .select({
      month: sql<string>`to_char(${users.createdAt}, 'YYYY-MM')`,
      count: count(),
    })
    .from(users)
    .where(ne(users.status, 'deleted'))
    .groupBy(sql`to_char(${users.createdAt}, 'YYYY-MM')`)
    .orderBy(sql`to_char(${users.createdAt}, 'YYYY-MM')`);

  // Build full 6-month array with zero-fill for missing months
  const data: { month: string; count: number }[] = [];
  const now = new Date();
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const match = rows.find((r) => r.month === key);
    data.push({ month: key, count: match?.count ?? 0 });
  }

  return NextResponse.json({ success: true, data });
}
