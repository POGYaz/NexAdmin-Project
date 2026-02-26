---
name: nexadmin-database
description: Perform NexAdmin database operations using Drizzle ORM and Neon. Use when defining schema, writing queries, running migrations, or when the user asks about NexAdmin database patterns.
---

# NexAdmin Database Operations

## Checklist

- [ ] Drizzle ORM only (never raw SQL)
- [ ] @neondatabase/serverless + drizzle-orm/neon-http adapter
- [ ] Cursor pagination: keyset on `(created_at DESC, id DESC)`
- [ ] User queries: `where status != 'deleted'`
- [ ] Dates: TIMESTAMPTZ (never TIMESTAMP)
- [ ] Flexible fields: JSONB
- [ ] Passwords: bcrypt, 12 rounds
- [ ] Reset tokens: SHA-256 hash (never plaintext)
- [ ] `updated_at`: use `$onUpdate()`

## Driver Setup

```typescript
// src/lib/db/index.ts
import { neon } from '@neondatabase/serverless';
import { drizzle } from 'drizzle-orm/neon-http';

const sql = neon(process.env.DATABASE_URL!);
export const db = drizzle(sql);
```

## Schema Conventions

**Dates:** Always `timestamp({ withTimezone: true })` (TIMESTAMPTZ)

```typescript
import { timestamp } from 'drizzle-orm/pg-core';

created_at: timestamp({ withTimezone: true }).defaultNow(),
updated_at: timestamp({ withTimezone: true }).defaultNow().$onUpdate(() => new Date()),
```

**Flexible fields:** Use `jsonb()`

```typescript
import { jsonb } from 'drizzle-orm/pg-core';

details: jsonb('details').$type<Record<string, unknown>>(),
```

## User Queries

Always exclude soft-deleted users:

```typescript
import { ne } from 'drizzle-orm';

where: and(ne(users.status, 'deleted'), ...)
// or: where: and(sql`${users.status} != 'deleted'`, ...) — prefer ne()
```

## Cursor Pagination (Keyset)

Use composite keyset on `(created_at DESC, id DESC)`:

```typescript
import { desc, and, lt, or, eq } from 'drizzle-orm';

// Decode cursor: { created_at, id }
const cursorObj = cursor ? JSON.parse(atob(cursor)) : null;

const rows = await db.query.users.findMany({
  where: cursorObj
    ? or(
        lt(users.created_at, cursorObj.created_at),
        and(
          eq(users.created_at, cursorObj.created_at),
          lt(users.id, cursorObj.id)
        )
      )
    : undefined,
  orderBy: [desc(users.created_at), desc(users.id)],
  limit: limit + 1,
});

const hasMore = rows.length > limit;
const data = hasMore ? rows.slice(0, limit) : rows;
const nextCursor = hasMore ? btoa(JSON.stringify({ created_at: data[data.length - 1].created_at, id: data[data.length - 1].id })) : null;
```

## Passwords

```typescript
import bcrypt from 'bcrypt';

const SALT_ROUNDS = 12;
const hash = await bcrypt.hash(password, SALT_ROUNDS);
const valid = await bcrypt.compare(plainPassword, hash);
```

## Reset Tokens

Store SHA-256 hash, never plaintext:

```typescript
import { createHash } from 'crypto';

const token = crypto.randomBytes(32).toString('hex');
const tokenHash = createHash('sha256').update(token).digest('hex');
// Store tokenHash in DB. Send token to user email.
// On reset: hash incoming token, compare to tokenHash.
```

## Migrations

| Environment | Command |
|-------------|---------|
| Development | `npx drizzle-kit push` (fast, no migration files) |
| Production | `npx drizzle-kit generate` then `npx drizzle-kit migrate` (versioned) |

Never use `push` in production. Always generate and migrate.
