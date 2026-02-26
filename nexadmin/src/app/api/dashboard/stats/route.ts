import { NextResponse } from 'next/server';
import { eq, ne, and, count, gte, sql } from 'drizzle-orm';
import { auth } from '@/lib/auth';
import { db } from '@/lib/db';
import { users } from '@/lib/db/schema';
import { hasPermission } from '@/lib/permissions';

// ─── GET /api/dashboard/stats ──────────────────────────
// FR-DASH-01: Total Users, Active Users, New Users (this month), Suspended Users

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

  const startOfMonth = new Date();
  startOfMonth.setDate(1);
  startOfMonth.setHours(0, 0, 0, 0);

  const [[totalResult], [activeResult], [newResult], [suspendedResult]] = await Promise.all([
    db.select({ value: count() }).from(users).where(ne(users.status, 'deleted')),
    db.select({ value: count() }).from(users).where(eq(users.status, 'active')),
    db.select({ value: count() }).from(users).where(and(ne(users.status, 'deleted'), gte(users.createdAt, startOfMonth))),
    db.select({ value: count() }).from(users).where(eq(users.status, 'suspended')),
  ]);

  return NextResponse.json({
    success: true,
    data: {
      totalUsers: totalResult?.value ?? 0,
      activeUsers: activeResult?.value ?? 0,
      newUsersThisMonth: newResult?.value ?? 0,
      suspendedUsers: suspendedResult?.value ?? 0,
    },
  });
}
