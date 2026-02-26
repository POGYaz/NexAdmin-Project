import { NextRequest, NextResponse } from 'next/server';
import { and, eq, gte, lte, desc, SQL } from 'drizzle-orm';
import { auth } from '@/lib/auth';
import { db } from '@/lib/db';
import { auditLogs, users } from '@/lib/db/schema';
import { hasPermission } from '@/lib/permissions';

// ─── GET /api/export/logs ──────────────────────────────
// SRS 7.7: Export audit logs as CSV (filtered)

export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json(
      { success: false, error: { code: 'UNAUTHORIZED', message: 'Authentication required' } },
      { status: 401 },
    );
  }

  if (!hasPermission(session.user.permissions, 'logs.read')) {
    return NextResponse.json(
      { success: false, error: { code: 'FORBIDDEN', message: 'Missing permission: logs.read' } },
      { status: 403 },
    );
  }

  const action = req.nextUrl.searchParams.get('action') ?? undefined;
  const actorId = req.nextUrl.searchParams.get('actor_id') ?? undefined;
  const targetType = req.nextUrl.searchParams.get('target_type') ?? undefined;
  const dateFrom = req.nextUrl.searchParams.get('date_from') ?? undefined;
  const dateTo = req.nextUrl.searchParams.get('date_to') ?? undefined;

  const conditions: SQL[] = [];
  if (action) conditions.push(eq(auditLogs.action, action));
  if (actorId) conditions.push(eq(auditLogs.actorId, actorId));
  if (targetType) conditions.push(eq(auditLogs.targetType, targetType));
  if (dateFrom) conditions.push(gte(auditLogs.createdAt, new Date(dateFrom)));
  if (dateTo) conditions.push(lte(auditLogs.createdAt, new Date(dateTo)));

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

  const rows = await db
    .select({
      id: auditLogs.id,
      actorEmail: auditLogs.actorEmail,
      actorName: users.name,
      action: auditLogs.action,
      targetType: auditLogs.targetType,
      targetId: auditLogs.targetId,
      ipAddress: auditLogs.ipAddress,
      createdAt: auditLogs.createdAt,
    })
    .from(auditLogs)
    .leftJoin(users, eq(auditLogs.actorId, users.id))
    .where(whereClause)
    .orderBy(desc(auditLogs.createdAt), desc(auditLogs.id));

  const header = 'id,actor_email,actor_name,action,target_type,target_id,ip_address,created_at';
  const csvRows = rows.map((r) =>
    [
      r.id,
      r.actorEmail ?? '',
      `"${(r.actorName ?? '').replace(/"/g, '""')}"`,
      r.action,
      r.targetType,
      r.targetId ?? '',
      r.ipAddress ?? '',
      r.createdAt?.toISOString() ?? '',
    ].join(','),
  );

  const csv = [header, ...csvRows].join('\n');

  return new NextResponse(csv, {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="audit-logs-${new Date().toISOString().slice(0, 10)}.csv"`,
    },
  });
}
