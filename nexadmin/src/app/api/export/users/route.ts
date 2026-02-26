import { NextRequest, NextResponse } from 'next/server';
import { and, ne, eq, or, ilike, SQL } from 'drizzle-orm';
import { auth } from '@/lib/auth';
import { db } from '@/lib/db';
import { users, roles } from '@/lib/db/schema';
import { hasPermission } from '@/lib/permissions';

// ─── GET /api/export/users ─────────────────────────────
// SRS 7.7: Export user list as CSV (filtered)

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

  const search = req.nextUrl.searchParams.get('search') ?? undefined;
  const status = req.nextUrl.searchParams.get('status') as 'active' | 'suspended' | undefined;

  const conditions: SQL[] = [ne(users.status, 'deleted')];
  if (status) conditions.push(eq(users.status, status));
  if (search) {
    const pattern = `%${search}%`;
    conditions.push(or(ilike(users.name, pattern), ilike(users.email, pattern))!);
  }

  const rows = await db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      department: users.department,
      status: users.status,
      roleName: roles.name,
      createdAt: users.createdAt,
      lastLoginAt: users.lastLoginAt,
    })
    .from(users)
    .leftJoin(roles, eq(users.roleId, roles.id))
    .where(and(...conditions))
    .orderBy(users.createdAt);

  const header = 'id,name,email,department,status,role,created_at,last_login_at';
  const csvRows = rows.map((r) =>
    [
      r.id,
      `"${(r.name ?? '').replace(/"/g, '""')}"`,
      r.email,
      `"${(r.department ?? '').replace(/"/g, '""')}"`,
      r.status,
      r.roleName ?? '',
      r.createdAt?.toISOString() ?? '',
      r.lastLoginAt?.toISOString() ?? '',
    ].join(','),
  );

  const csv = [header, ...csvRows].join('\n');

  return new NextResponse(csv, {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="users-${new Date().toISOString().slice(0, 10)}.csv"`,
    },
  });
}
