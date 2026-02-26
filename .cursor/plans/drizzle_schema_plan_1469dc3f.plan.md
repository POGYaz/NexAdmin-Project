---
name: Drizzle Schema Plan
overview: Plan the Drizzle ORM schema file at `src/lib/db/schema.ts` defining all 5 database tables (users, roles, audit_logs, password_reset_tokens, settings) with enums, indexes, JSONB fields, foreign keys, and `$onUpdate()` hooks per the SRS Section 8.
todos:
  - id: install-deps
    content: Install drizzle-orm, @neondatabase/serverless, and drizzle-kit in nexadmin/
    status: completed
  - id: create-schema
    content: Create src/lib/db/schema.ts with pgEnum, all 5 tables, indexes (partial unique on email, composite on audit_logs), JSONB defaults, FKs, and $onUpdate()
    status: completed
  - id: create-db-client
    content: Create src/lib/db/index.ts with Neon driver + Drizzle adapter
    status: completed
  - id: create-drizzle-config
    content: Create drizzle.config.ts for drizzle-kit (schema path, connection string from env)
    status: completed
  - id: push-schema
    content: Run drizzle-kit push to apply schema to Neon dev database
    status: completed
isProject: false
---

# Drizzle Schema Plan

## Prerequisites (dependencies to install)

Before writing the schema, install the required packages in `nexadmin/`:

- `drizzle-orm` -- ORM
- `@neondatabase/serverless` -- Neon driver
- `drizzle-kit` -- migration tooling (devDependency)

## File to create

**[nexadmin/src/lib/db/schema.ts](nexadmin/src/lib/db/schema.ts)** -- single file containing all tables, enums, relations, and indexes.

## Enum: `userStatusEnum`

Define a Postgres enum via `pgEnum` for the `status` column on the users table:

- Values: `'active'`, `'suspended'`, `'deleted'`
- Used as `userStatusEnum('status').default('active').notNull()`

## Table 1: `roles`

Defined first because `users.role_id` references it.

- `id` -- UUID, PK, `defaultRandom()`
- `name` -- VARCHAR(50), UNIQUE, NOT NULL
- `description` -- TEXT, NULLABLE
- `permissions` -- JSONB, NOT NULL, default `[]`, typed as `string[]`
- `is_system` -- BOOLEAN, default `false`
- `created_at` -- TIMESTAMPTZ, `defaultNow()`
- `updated_at` -- TIMESTAMPTZ, `defaultNow()`, `$onUpdate(() => new Date())`

## Table 2: `users`

- `id` -- UUID, PK, `defaultRandom()`
- `name` -- VARCHAR(100), NOT NULL
- `email` -- VARCHAR(255), NOT NULL (unique partial index separately)
- `password_hash` -- TEXT, NULLABLE (null for OAuth-only)
- `avatar_url` -- TEXT, NULLABLE
- `role_id` -- UUID, FK -> `roles.id`, NOT NULL
- `department` -- VARCHAR(100), NULLABLE
- `status` -- `userStatusEnum`, default `'active'`, NOT NULL
- `last_login_at` -- TIMESTAMPTZ, NULLABLE
- `login_attempts` -- INTEGER, default `0`
- `locked_until` -- TIMESTAMPTZ, NULLABLE
- `created_at` -- TIMESTAMPTZ, `defaultNow()`
- `updated_at` -- TIMESTAMPTZ, `defaultNow()`, `$onUpdate(() => new Date())`

**Indexes on users:**

1. Partial unique index on `email` WHERE `status != 'deleted'` -- use `uniqueIndex().on(users.email).where(sql\`status != 'deleted')`
2. Index on `department`
3. Index on `status`

## Table 3: `audit_logs`

Immutable table (no `updated_at`).

- `id` -- UUID, PK, `defaultRandom()`
- `actor_id` -- UUID, FK -> `users.id`, NULLABLE (null for pre-auth events)
- `actor_email` -- VARCHAR(255), NULLABLE
- `action` -- VARCHAR(50), NOT NULL
- `target_type` -- VARCHAR(50), NOT NULL
- `target_id` -- UUID, NULLABLE
- `details` -- JSONB, NULLABLE, typed as `Record<string, unknown>`
- `ip_address` -- TEXT, NULLABLE (Drizzle doesn't have native `inet`; use `text` or `customType`)
- `created_at` -- TIMESTAMPTZ, `defaultNow()`

**Indexes on audit_logs:**

1. Composite index on `(created_at DESC, id DESC)` -- for cursor-based pagination
2. Index on `action`
3. Index on `actor_id`
4. Index on `target_type`

## Table 4: `password_reset_tokens`

- `id` -- UUID, PK, `defaultRandom()`
- `user_id` -- UUID, FK -> `users.id`, NOT NULL
- `token_hash` -- TEXT, NOT NULL (SHA-256 hash, never plaintext)
- `expires_at` -- TIMESTAMPTZ, NOT NULL
- `used_at` -- TIMESTAMPTZ, NULLABLE
- `created_at` -- TIMESTAMPTZ, `defaultNow()`

No `updated_at` (tokens are consumed, not updated).

## Table 5: `settings`

- `id` -- UUID, PK, `defaultRandom()`
- `key` -- VARCHAR(100), UNIQUE, NOT NULL
- `value` -- JSONB, NOT NULL
- `updated_by` -- UUID, FK -> `users.id`, NULLABLE (null for seed data)
- `updated_at` -- TIMESTAMPTZ, `defaultNow()`, `$onUpdate(() => new Date())`

No `created_at` per SRS (settings table only has `updated_at`).

## Drizzle Relations

Define relations for type-safe query builder:

- `users` -> `roles`: many-to-one via `role_id`
- `audit_logs` -> `users`: many-to-one via `actor_id`
- `password_reset_tokens` -> `users`: many-to-one via `user_id`
- `settings` -> `users`: many-to-one via `updated_by`
- `roles` -> `users`: one-to-many inverse
- `users` -> `audit_logs`: one-to-many inverse
- `users` -> `password_reset_tokens`: one-to-many inverse

## `ip_address` column strategy

Drizzle `pg-core` doesn't have a built-in `inet` type. Two options:

- **Option A**: Use `inet()` from `drizzle-orm/pg-core` (supported since drizzle-orm 0.29+)
- **Option B**: Use `text()` and handle formatting at the application level

Will check the installed Drizzle version and use `inet()` if available, otherwise `text()`.

## Additional file: `nexadmin/drizzle.config.ts`

Config for drizzle-kit pointing to the schema and Neon connection string.

## Additional file: `nexadmin/src/lib/db/index.ts`

DB client setup using `@neondatabase/serverless` + `drizzle-orm/neon-http`.

## Dependency diagram

```mermaid
erDiagram
    roles ||--o{ users : "role_id"
    users ||--o{ audit_logs : "actor_id"
    users ||--o{ password_reset_tokens : "user_id"
    users ||--o{ settings : "updated_by"

    roles {
        uuid id PK
        varchar name UK
        text description
        jsonb permissions
        boolean is_system
        timestamptz created_at
        timestamptz updated_at
    }

    users {
        uuid id PK
        varchar name
        varchar email
        text password_hash
        text avatar_url
        uuid role_id FK
        varchar department
        enum status
        timestamptz last_login_at
        integer login_attempts
        timestamptz locked_until
        timestamptz created_at
        timestamptz updated_at
    }

    audit_logs {
        uuid id PK
        uuid actor_id FK
        varchar actor_email
        varchar action
        varchar target_type
        uuid target_id
        jsonb details
        text ip_address
        timestamptz created_at
    }

    password_reset_tokens {
        uuid id PK
        uuid user_id FK
        text token_hash
        timestamptz expires_at
        timestamptz used_at
        timestamptz created_at
    }

    settings {
        uuid id PK
        varchar key UK
        jsonb value
        uuid updated_by FK
        timestamptz updated_at
    }
```



