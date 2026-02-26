import { NextRequest, NextResponse } from 'next/server';
import { and, eq, or, lt, gt, gte, lte, desc, asc, count, SQL } from 'drizzle-orm';
import { z } from 'zod';
import { auth } from '@/lib/auth';
import { db } from '@/lib/db';
import { auditLogs, users } from '@/lib/db/schema';
import { hasPermission } from '@/lib/permissions';

// ─── Query schema ──────────────────────────────────────

const logsQuerySchema = z.object({
  cursor: z.string().nullish(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  action: z.string().max(50).optional(),
  actor_id: z.string().uuid().optional(),
  target_type: z.string().max(50).optional(),
  date_from: z.string().datetime().optional(),
  date_to: z.string().datetime().optional(),
});

function encodeCursor(row: { createdAt: Date; id: string }): string {
  return Buffer.from(
    JSON.stringify({ created_at: row.createdAt.toISOString(), id: row.id }),
  ).toString('base64url');
}

function decodeCursor(cursor: string): { created_at: string; id: string } | null {
  try {
    const parsed = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf-8'));
    if (parsed.created_at && parsed.id) return parsed;
    return null;
  } catch {
    return null;
  }
}

// ─── GET /api/logs ─────────────────────────────────────
// FR-LOG-03: cursor-paginated, filterable by date/user/action via indexed columns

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

  const params = Object.fromEntries(req.nextUrl.searchParams);
  const parsed = logsQuerySchema.safeParse(params);
  if (!parsed.success) {
    return NextResponse.json(
      { success: false, error: { code: 'VALIDATION_ERROR', message: 'Invalid query parameters', details: parsed.error.flatten() } },
      { status: 400 },
    );
  }

  const { cursor, limit, action, actor_id, target_type, date_from, date_to } = parsed.data;

  const conditions: SQL[] = [];

  if (action) conditions.push(eq(auditLogs.action, action));
  if (actor_id) conditions.push(eq(auditLogs.actorId, actor_id));
  if (target_type) conditions.push(eq(auditLogs.targetType, target_type));
  if (date_from) conditions.push(gte(auditLogs.createdAt, new Date(date_from)));
  if (date_to) conditions.push(lte(auditLogs.createdAt, new Date(date_to)));

  if (cursor) {
    const cursorObj = decodeCursor(cursor);
    if (cursorObj) {
      const cursorDate = new Date(cursorObj.created_at);
      conditions.push(
        or(
          lt(auditLogs.createdAt, cursorDate),
          and(eq(auditLogs.createdAt, cursorDate), lt(auditLogs.id, cursorObj.id))!,
        )!,
      );
    }
  }

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

  const rows = await db
    .select({
      id: auditLogs.id,
      actorId: auditLogs.actorId,
      actorEmail: auditLogs.actorEmail,
      actorName: users.name,
      action: auditLogs.action,
      targetType: auditLogs.targetType,
      targetId: auditLogs.targetId,
      details: auditLogs.details,
      ipAddress: auditLogs.ipAddress,
      createdAt: auditLogs.createdAt,
    })
    .from(auditLogs)
    .leftJoin(users, eq(auditLogs.actorId, users.id))
    .where(whereClause)
    .orderBy(desc(auditLogs.createdAt), desc(auditLogs.id))
    .limit(limit + 1);

  const hasMore = rows.length > limit;
  const data = hasMore ? rows.slice(0, limit) : rows;
  const nextCursor = hasMore && data.length > 0
    ? encodeCursor(data[data.length - 1])
    : null;

  // Total count excluding cursor condition
  const countConditions = conditions.filter((_, i) => {
    if (cursor) return i < conditions.length - 1;
    return true;
  });
  const countWhere = countConditions.length > 0 ? and(...countConditions) : undefined;
  const [totalResult] = await db
    .select({ value: count() })
    .from(auditLogs)
    .where(countWhere);

  return NextResponse.json({
    success: true,
    data,
    meta: {
      next_cursor: nextCursor,
      has_more: hasMore,
      total: totalResult?.value ?? 0,
    },
  });
}
