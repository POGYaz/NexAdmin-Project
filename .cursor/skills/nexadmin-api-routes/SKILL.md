---
name: nexadmin-api-routes
description: Build NexAdmin API routes following project conventions. Use when creating or modifying API routes in src/app/api/, implementing REST endpoints, or when the user asks about NexAdmin API patterns.
---

# NexAdmin API Routes

## Checklist for Every API Route

- [ ] Validate inputs with Zod from `src/lib/validations/`
- [ ] Check permissions with `hasPermission()` from `src/lib/permissions.ts`
- [ ] Wrap responses in standard envelope `{ success, data?, error?, meta? }`
- [ ] For list endpoints: cursor-based pagination only (never offset)
- [ ] After mutations: call `logAction()` from `src/lib/audit.ts`
- [ ] Exclude soft-deleted users (`status != 'deleted'`) from all default queries
- [ ] For PATCH routes with Manager role: call `canManagerEditUser()` before allowing edit

## Input Validation

Import Zod schemas from `src/lib/validations/{entity}.ts`. Validate on the server even if client validated.

```typescript
import { createUserSchema } from '@/lib/validations/users';

const parsed = createUserSchema.safeParse(body);
if (!parsed.success) {
  return NextResponse.json({
    success: false,
    error: { code: 'VALIDATION_ERROR', message: 'Invalid input', details: parsed.error.flatten() },
  }, { status: 400 });
}
```

## Permission Check

```typescript
import { hasPermission } from '@/lib/permissions';

if (!hasPermission(session, 'users.read')) {
  return NextResponse.json({
    success: false,
    error: { code: 'FORBIDDEN', message: 'Insufficient permissions' },
  }, { status: 403 });
}
```

## Manager Scoping on PATCH

For PATCH routes that modify users, Managers can only edit users in their department:

```typescript
import { canManagerEditUser } from '@/lib/permissions';

if (!canManagerEditUser(session, targetUser)) {
  return NextResponse.json({
    success: false,
    error: { code: 'FORBIDDEN', message: 'Cannot edit users outside your department' },
  }, { status: 403 });
}
```

## Response Envelope

**Success:**
```typescript
{ success: true, data: T, meta?: { next_cursor, has_more, total } }
```

**Error:**
```typescript
{ success: false, error: { code: string, message: string, details?: object } }
```

## Cursor Pagination (List Endpoints)

Never use offset. Use cursor-based pagination with `cursor`, `limit`, `sort`, `order` query params. Return `meta: { next_cursor, has_more }`.

## Audit Logging

After any mutation (create, update, delete, status change):

```typescript
import { logAction } from '@/lib/audit';

await logAction({
  action: 'user.created',
  actor_id: session.user.id,
  target_type: 'user',
  target_id: newUser.id,
  details: { ... },
});
```

## Soft-Delete Exclusion

All user queries must exclude `status = 'deleted'`:

```typescript
where: and(ne(users.status, 'deleted'), ...)
```

## Error Code Reference

| HTTP | Code | Use When |
|------|------|----------|
| 400 | VALIDATION_ERROR | Invalid input (Zod failure) |
| 401 | UNAUTHORIZED | No valid session |
| 403 | FORBIDDEN | Insufficient permissions |
| 404 | NOT_FOUND | Resource does not exist |
| 409 | CONFLICT | Duplicate (e.g. email exists) |
| 429 | RATE_LIMITED | Too many requests |
| 500 | INTERNAL_ERROR | Unexpected server error |
