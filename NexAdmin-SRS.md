

**Software Requirements Specification**

NexAdmin

Enterprise Admin Dashboard

Version 1.2

February 22, 2026

Author: Yaz

Status: Final

# **Table of Contents**

# **1\. Introduction**

## **1.1 Purpose**

This document defines the software requirements for NexAdmin, an enterprise-grade admin dashboard for managing users, roles, permissions, and system activity. It serves as the primary reference for design, development, and testing.

## **1.2 Scope**

NexAdmin is a B2B internal tool that provides organizations with a centralized platform for:

* User account management (CRUD, invite, suspend, delete)

* Role-based access control (RBAC) with custom permission sets

* Real-time activity audit logs with filtering and export

* Analytics dashboard with key organizational metrics

* System settings and configuration management

NexAdmin is NOT a customer-facing product. It is an internal administration tool designed for operations teams, IT administrators, and management.

## **1.3 Definitions & Acronyms**

| Term | Definition |
| :---- | :---- |
| SRS | Software Requirements Specification |
| RBAC | Role-Based Access Control |
| CRUD | Create, Read, Update, Delete |
| ORM | Object-Relational Mapping |
| MFA | Multi-Factor Authentication (v2 consideration) |
| JWT | JSON Web Token |
| SSR | Server-Side Rendering |
| API | Application Programming Interface |
| PaaS | Platform as a Service |
| CDN | Content Delivery Network |
| CORS | Cross-Origin Resource Sharing |

## **1.4 Technology Stack**

| Layer | Technology | Rationale |
| :---- | :---- | :---- |
| Frontend | Next.js 14 (App Router) | SSR, RSC, file-based routing, industry standard |
| UI Components | shadcn/ui \+ Tailwind CSS | Accessible, customizable, minimal bundle |
| Database | Neon (Serverless Postgres) | Serverless scaling, branching, generous free tier |
| ORM | Drizzle ORM \+ drizzle-kit | Type-safe, lightweight, Neon-native, migration support |
| Authentication | NextAuth.js v5 (JWT strategy) | Flexible providers, JWT sessions, RBAC hooks |
| Charts | Recharts | Composable, React-native, lightweight |
| Deployment | CranL (cranl.com) | PaaS with GitHub integration, free CDN/SSL/DDoS, managed infra |
| Email | Resend | Developer-friendly transactional email API |
| Validation | Zod | Runtime schema validation, TypeScript-native |

## **1.5 Revision History**

| Version | Date | Changes | Author |
| :---- | :---- | :---- | :---- |
| 1.0 | 2026-02-22 | Initial draft | Yaz |
| 1.1 | 2026-02-22 | Senior review \#1: fixed auth strategy, added missing tables, API contract, pagination, validation, error handling, CranL deployment | Yaz |
| 1.2 | 2026-02-22 | Senior review \#2: JWT logout clarification, token cleanup, cache consistency, Manager NULL scoping, role permission fixes, rate limiting, audit log schemas, Dockerfile, search strategy, CORS, default permission matrix | Yaz |

# **2\. Overall Description**

## **2.1 Product Perspective**

NexAdmin is a standalone web application. It does not depend on or integrate with existing enterprise systems in its initial version, but is designed with API-first architecture to allow future integrations (SSO, LDAP, third-party HR tools).

## **2.2 User Classes**

| Role | Description | Access Level |
| :---- | :---- | :---- |
| Super Admin | System owner with unrestricted access. Can manage all users, roles, settings, and audit logs. | Full |
| Admin | Organization administrator. Can manage users, assign roles, and view audit logs. Cannot modify system settings or delete other Admins. | High |
| Manager | Team lead. Can view all users but only edit users within their assigned department. Cannot manage roles or settings. | Medium |
| Viewer | Read-only access. Can view dashboards and user lists but cannot modify anything. | Low |

## **2.3 Default Permission Matrix**

The following table is the canonical source of truth for default role permissions. Seed data and RBAC middleware must match this matrix exactly.

| Permission | Super Admin | Admin | Manager | Viewer |
| :---- | :---- | :---- | :---- | :---- |
| users.read | ✓ | ✓ | ✓ | ✓ |
| users.create | ✓ | ✓ | ✗ | ✗ |
| users.update | ✓ | ✓ | ✓ (own dept only) | ✗ |
| users.delete | ✓ | ✓ | ✗ | ✗ |
| roles.manage | ✓ | ✗ | ✗ | ✗ |
| logs.read | ✓ | ✓ | ✗ | ✗ |
| dashboard.read | ✓ | ✓ | ✓ | ✓ |
| settings.manage | ✓ | ✗ | ✗ | ✗ |

## **2.4 Manager Scoping Rules**

Manager permissions are scoped by the department field on the users table. The following rules apply:

* A Manager can only edit (PATCH) users whose department matches their own department.

* A Manager with department \= NULL cannot edit any users. They are treated as view-only until a department is assigned.

* Users with department \= NULL can only be edited by Admin or Super Admin, not by any Manager.

* This scoping is enforced at the API middleware level, not via database constraints.

* Managers can view all users regardless of department (users.read is not scoped).

## **2.5 Operating Environment**

* Modern web browsers: Chrome 90+, Firefox 90+, Safari 15+, Edge 90+

* Responsive: Desktop-first with tablet support (1024px+)

* Server: CranL managed Node.js runtime with auto-scaling

* Database: Neon serverless Postgres (auto-scaling, connection pooling)

* CDN: CranL built-in CDN with global edge locations

## **2.6 Design Constraints**

* Must be deployable on CranL PaaS via GitHub integration

* Database must use Neon serverless Postgres (external, not CranL managed DB)

* All API routes must be protected by authentication middleware

* Must follow WCAG 2.1 AA accessibility guidelines

* Initial load time must not exceed 3 seconds on 3G connections

* All environment variables managed via CranL dashboard, not committed to repo

* CORS configured to allow only the application's own origin (NEXTAUTH\_URL). No wildcard origins.

# **3\. UI/UX Design Direction**

## **3.1 Design Philosophy**

The visual language of NexAdmin is inspired by warm, earthy, minimalist design rather than the typical AI/SaaS aesthetic of neon gradients, glass morphism, and dark themes with electric blue accents.

The design follows the philosophy: sophisticated simplicity. Every element must earn its place. No decorative gradients. No glowing borders. No floating particles. Just clean information hierarchy with a warm, grounded palette.

## **3.2 Color Palette**

The color system is built on warm neutrals with dark olive-green accents, creating a calm and professional atmosphere.

| Token | Hex Value | Usage |
| :---- | :---- | :---- |
| Background (Primary) | \#F5F0E8 | Main page background, warm cream |
| Background (Surface) | \#FFFFFF | Cards, panels, elevated surfaces |
| Background (Subtle) | \#E8EDE5 | Table row alternation, hover states, tags |
| Foreground (Primary) | \#1A1A1A | Primary text, headings |
| Foreground (Secondary) | \#6B6560 | Secondary text, labels, timestamps (WCAG AA verified) |
| Accent (Primary) | \#2D3B2D | Buttons, active states, navigation, headers |
| Accent (Hover) | \#3D4F3D | Button hover, link hover |
| Accent (Muted) | \#4A6741 | Icons, badges, selected items |
| Border | \#C5C0B6 | Card borders, dividers, input borders |
| Border (Subtle) | \#DDD8CE | Table borders, separator lines |
| Destructive | \#9B3B3B | Delete actions, error states (muted red, not bright) |
| Success | \#3B6B3B | Success toasts, positive indicators |
| Warning | \#8B7B3B | Warning states, caution badges |

**Accessibility note:** The secondary text color was changed from \#8B8577 to \#6B6560 to meet WCAG 2.1 AA 4.5:1 contrast ratio against the cream background (\#F5F0E8). All color combinations must be verified with a contrast checker before implementation.

## **3.3 Typography**

| Element | Font | Size | Weight |
| :---- | :---- | :---- | :---- |
| Page Title | Inter | 28px | 700 (Bold) |
| Section Heading | Inter | 20px | 600 (Semi-Bold) |
| Card Title | Inter | 16px | 600 (Semi-Bold) |
| Body Text | Inter | 14px | 400 (Regular) |
| Label / Caption | Inter | 12px | 500 (Medium) |
| Code / Monospace | JetBrains Mono | 13px | 400 (Regular) |
| Button | Inter | 14px | 500 (Medium) |

## **3.4 Component Style**

**Buttons:** Solid dark green background (\#2D3B2D) with white text. No gradients, no shadows. Rounded corners (8px radius). Hover state darkens slightly. Secondary buttons use outlined style with green border. Destructive buttons use muted red (\#9B3B3B).

**Cards:** White background, 1px solid border (\#C5C0B6), 12px border-radius. Minimal shadow (0 1px 3px rgba(0,0,0,0.04)). No hover glow effects.

**Tables:** Clean horizontal lines only. Dark green header row with white text. Alternating rows use subtle olive tint (\#E8EDE5). No vertical borders.

**Inputs:** White background, 1px solid border (\#C5C0B6), 8px radius. Focus state shows olive-green border (\#3D4F3D) with no glow or ring. Error state shows muted red border (\#9B3B3B) with inline error message below.

**Navigation:** Left sidebar with dark green background (\#2D3B2D). Active item shows slightly lighter green. Icons are simple, monoline (Lucide icons). Logo area at top, user profile at bottom.

**Badges/Tags:** Subtle background tints with matching text color. No bright neon colors. Role badges use muted green, status badges use warm tones.

**Loading States:** Skeleton placeholders matching card/table shapes with subtle pulse animation on cream background. No spinners.

**Empty States:** Centered illustration-free message with descriptive text and a primary action button (e.g., 'No users yet. Create your first user.').

**Error States:** Inline error messages below form fields in muted red. Toast notifications for API errors with dismiss action. Full-page error boundary with retry button.

## **3.5 Anti-Patterns (What NOT to Do)**

The following design patterns are explicitly excluded from NexAdmin:

* No neon colors (electric blue, bright purple, hot pink)

* No gradient backgrounds or gradient text

* No glassmorphism or frosted glass effects

* No dark mode as default (light warm theme only)

* No animated particles, floating dots, or decorative motion

* No oversized hero sections or marketing-style layouts

* No 3D elements or isometric illustrations

* No heavy drop shadows or elevation-heavy design

## **3.6 Reference Aesthetic**

The visual direction is inspired by the DEEP.SA / alAPI website (deep.sa). Key characteristics borrowed:

* Warm beige/cream backgrounds instead of pure white or dark gray

* Dark olive-green as the primary accent instead of blue

* Clean code blocks with dark backgrounds and muted syntax colors

* Generous whitespace and breathing room between elements

* Professional, understated feel that prioritizes content over decoration

* Rounded but not overly rounded corners (8-12px, not pill-shaped)

# **4\. Functional Requirements**

## **4.1 Authentication & Authorization**

| ID | Requirement | Priority |
| :---- | :---- | :---- |
| FR-AUTH-01 | System shall support email/password authentication via NextAuth.js v5 with credentials provider using the JWT session strategy | Must |
| FR-AUTH-02 | System shall support Google OAuth as a secondary login method | Should |
| FR-AUTH-03 | System shall enforce password policy: minimum 8 characters, 1 uppercase, 1 number, 1 special character. Validated with Zod on both client and server. | Must |
| FR-AUTH-04 | System shall implement JWT-based session management. Token expiry reads from the settings table (default: 24 hours). The custom authorize() callback returns user id, role, permissions, and department in the JWT payload. | Must |
| FR-AUTH-05 | System shall lock accounts after 5 consecutive failed login attempts for 15 minutes. Lock state stored in users.locked\_until column. | Must |
| FR-AUTH-06 | System shall provide a forgot password flow: generate a time-limited token (1 hour expiry), store hash in password\_reset\_tokens table, send reset link via Resend. When a new token is created, delete all existing tokens for that user. | Should |
| FR-AUTH-07 | System shall redirect unauthenticated users to the login page via Next.js middleware | Must |
| FR-AUTH-08 | System shall enforce role-based route protection: middleware extracts role/permissions from JWT, validates against route permission map, returns 403 on unauthorized access. | Must |
| FR-AUTH-09 | Logout shall clear the JWT cookie on the client side. JWTs are stateless and cannot be revoked server-side in v1. The token remains technically valid until expiry but is no longer sent with requests. Server-side token blacklisting is a v2 consideration. | Must |

## **4.2 User Management**

| ID | Requirement | Priority |
| :---- | :---- | :---- |
| FR-USER-01 | Admin shall be able to create new user accounts with name, email, role, and optional department. All fields validated with Zod schema. | Must |
| FR-USER-02 | Admin shall be able to view all users in a paginated (cursor-based), searchable, sortable table. Search uses ILIKE with %query% on name and email columns (sufficient for 10K users). | Must |
| FR-USER-03 | Admin shall be able to edit user details: name, email, role, department, status | Must |
| FR-USER-04 | Admin shall be able to suspend or reactivate user accounts | Must |
| FR-USER-05 | Admin shall be able to soft-delete users (status set to 'deleted'). Soft-deleted users are excluded from all default queries. Email uniqueness uses a partial index (WHERE status \!= 'deleted') to allow re-registration. | Must |
| FR-USER-06 | System shall send invitation emails to newly created users via Resend | Should |
| FR-USER-07 | Admin shall be able to bulk-select users for status changes (suspend, activate, delete) | Could |
| FR-USER-08 | Admin shall be able to export user list as CSV via /api/export/users endpoint | Could |
| FR-USER-09 | System shall display user profile cards with avatar, role badge, last login, and account age | Should |
| FR-USER-10 | Manager shall only be able to edit users within their own department. A Manager with NULL department cannot edit any users. Users with NULL department can only be edited by Admin or Super Admin. Enforced at API middleware level. | Must |

## **4.3 Role-Based Access Control (RBAC)**

| ID | Requirement | Priority |
| :---- | :---- | :---- |
| FR-RBAC-01 | System shall support 4 default roles: Super Admin, Admin, Manager, Viewer. Default roles are marked is\_system=true and cannot be deleted. Default permissions are defined in Section 2.3. | Must |
| FR-RBAC-02 | Super Admin shall be able to create custom roles with specific permission sets | Should |
| FR-RBAC-03 | Permissions shall be granular: users.read, users.create, users.update, users.delete, roles.manage, logs.read, dashboard.read, settings.manage | Must |
| FR-RBAC-04 | Each role shall have a clearly defined permission matrix visible in the UI | Must |
| FR-RBAC-05 | System shall prevent role escalation (user cannot assign a role with permissions they do not have) | Must |
| FR-RBAC-06 | System shall prevent the last Super Admin from being downgraded or deleted | Must |

## **4.4 Activity & Audit Logs**

| ID | Requirement | Priority |
| :---- | :---- | :---- |
| FR-LOG-01 | System shall log all CRUD operations on users, roles, and settings with timestamp, actor, action, and target | Must |
| FR-LOG-02 | System shall log all authentication events: login, logout, failed attempts, password resets. Pre-auth events (failed login) use actor\_email instead of actor\_id since the user may not be authenticated. | Must |
| FR-LOG-03 | Admin shall be able to view logs in a paginated table (cursor-based, keyset on created\_at \+ id) with filters: date range, user, action type. Log search uses indexed column filtering (action, actor\_id, target\_type), not full-text ILIKE, to maintain performance at 1M+ rows. | Must |
| FR-LOG-04 | Admin shall be able to filter logs by action type, actor, target type, and date range via query parameters | Should |
| FR-LOG-05 | Admin shall be able to export filtered logs as CSV via /api/export/logs endpoint | Could |
| FR-LOG-06 | Logs shall be immutable (no edit or delete functionality). No API endpoint for mutation exists. | Must |
| FR-LOG-07 | Each log entry shall include: ID, timestamp, actor\_id (nullable), actor\_email, action, target\_type, target\_id, IP address, details (JSON). See Section 4.5 for details schema. | Must |

## **4.5 Audit Log Detail Schemas**

The details JSONB field follows a predictable schema per action type to enable consistent querying and UI rendering:

| Action | Details Schema | Example |
| :---- | :---- | :---- |
| user.create | { user\_id, email, role } | { "user\_id": "uuid", "email": "a@b.com", "role": "Viewer" } |
| user.update | { changes: { field: { old, new } } } | { "changes": { "name": { "old": "Ali", "new": "Ali K." } } } |
| user.delete | { email, was\_status } | { "email": "a@b.com", "was\_status": "active" } |
| user.suspend | { email, reason? } | { "email": "a@b.com" } |
| user.activate | { email } | { "email": "a@b.com" } |
| role.create | { role\_name, permissions } | { "role\_name": "Editor", "permissions": \["users.read"\] } |
| role.update | { changes: { field: { old, new } } } | { "changes": { "permissions": { "old": \[...\], "new": \[...\] } } } |
| role.delete | { role\_name } | { "role\_name": "Editor" } |
| auth.login | { method } | { "method": "credentials" | "google" } |
| auth.login\_failed | { reason } | { "reason": "invalid\_password" | "account\_locked" | "user\_not\_found" } |
| auth.logout | {} | {} |
| auth.password\_reset\_request | { email } | { "email": "a@b.com" } |
| auth.password\_reset\_complete | {} | {} |
| settings.update | { key, old\_value, new\_value } | { "key": "session\_timeout", "old\_value": 86400, "new\_value": 43200 } |

## **4.6 Analytics Dashboard**

| ID | Requirement | Priority |
| :---- | :---- | :---- |
| FR-DASH-01 | Dashboard shall display summary cards: Total Users (non-deleted), Active Users, New Users (this month), Suspended Users | Must |
| FR-DASH-02 | Dashboard shall display a line chart showing user growth over time (last 6 months) | Should |
| FR-DASH-03 | Dashboard shall display a bar chart of users by role distribution | Should |
| FR-DASH-04 | Dashboard shall display a table of recent activity (last 10 log entries) | Must |
| FR-DASH-05 | Dashboard data shall refresh on page load (SSR) with optional client-side polling (60s interval) | Should |
| FR-DASH-06 | Dashboard shall display login activity chart (logins per day, last 30 days) | Could |

## **4.7 System Settings**

| ID | Requirement | Priority |
| :---- | :---- | :---- |
| FR-SET-01 | Super Admin shall be able to configure organization name and branding (logo upload) | Could |
| FR-SET-02 | Super Admin shall be able to configure session timeout duration. This value is read by NextAuth JWT callback to set token expiry. | Should |
| FR-SET-03 | Super Admin shall be able to configure default role for new users | Should |
| FR-SET-04 | Super Admin shall be able to toggle email notifications on/off | Could |
| FR-SET-05 | System shall persist settings in the database, not environment variables. Application reads settings on startup and caches in memory with 5-minute TTL. Settings changes are eventually consistent, not immediate. This is an accepted v1 tradeoff documented for operators. | Must |

# **5\. Non-Functional Requirements**

## **5.1 Performance**

| ID | Requirement | Target |
| :---- | :---- | :---- |
| NFR-PERF-01 | Initial page load (LCP) | \< 2.5 seconds |
| NFR-PERF-02 | API response time (p95) | \< 500ms |
| NFR-PERF-03 | Database query time (p95) | \< 200ms |
| NFR-PERF-04 | Time to Interactive (TTI) | \< 3.5 seconds |
| NFR-PERF-05 | User table pagination (cursor-based) | \< 300ms |
| NFR-PERF-06 | Audit log filtered query (indexed columns, cursor-based) | \< 500ms for 1M+ records |

## **5.2 Security**

* All data transmitted over HTTPS (enforced by CranL free SSL)

* Passwords hashed with bcrypt (minimum 12 rounds)

* SQL injection prevention via Drizzle ORM parameterized queries

* XSS prevention via React automatic escaping and CSP headers

* CSRF protection via NextAuth.js built-in tokens

* Rate limiting on authentication endpoints: 10 requests/minute per IP for login, 3 requests/hour per email for forgot-password (prevents email spam abuse)

* Sensitive data (emails, IPs) encrypted at rest in Neon

* Role-based API middleware validates permissions on every protected route

* DDoS protection provided by CranL infrastructure

* CORS: Only the application origin (NEXTAUTH\_URL) is allowed. No wildcard origins. Configured via Next.js API middleware headers.

* Password reset tokens stored as SHA-256 hashes, never plaintext. Old tokens deleted when new one is created for same user.

## **5.3 Scalability**

The system shall support up to 10,000 users and 1 million audit log entries without degradation. Neon serverless Postgres handles auto-scaling of compute and storage. CranL handles horizontal scaling of the application layer. Audit logs use cursor-based pagination with a composite index on (created\_at, id) to maintain performance at scale.

## **5.4 Reliability**

* Target uptime: 99.9% (aligning with Neon and CranL SLAs)

* Database: Neon provides automatic backups and point-in-time recovery

* Error boundaries in React to prevent full-page crashes

* Global error handling middleware for API routes

* Zero-downtime deployments via CranL

## **5.5 Accessibility**

NexAdmin shall conform to WCAG 2.1 Level AA. shadcn/ui components provide built-in accessibility (ARIA labels, keyboard navigation, focus management). All interactive elements must be operable via keyboard. Color contrast ratios must meet 4.5:1 minimum for normal text. The secondary text color (\#6B6560 on \#F5F0E8) has been verified to meet this threshold.

# **6\. API Contract**

## **6.1 Response Format**

All API endpoints return a consistent JSON envelope:

// Success response

{

  "success": true,

  "data": T,

  "meta": {                    // Only for paginated endpoints

    "next\_cursor": "string",   // null if no more pages

    "has\_more": boolean,

    "total": number            // Only when feasible (not on 1M+ tables)

  }

}

// Error response

{

  "success": false,

  "error": {

    "code": "VALIDATION\_ERROR", // Machine-readable error code

    "message": "Email already exists", // Human-readable message

    "details": {}               // Optional: field-level errors for 400s

  }

}

## **6.2 Error Codes**

| HTTP Status | Error Code | Description |
| :---- | :---- | :---- |
| 400 | VALIDATION\_ERROR | Invalid input. Details field contains per-field errors from Zod. |
| 401 | UNAUTHORIZED | No valid session. Redirect to login. |
| 403 | FORBIDDEN | Valid session but insufficient permissions for this action. |
| 403 | ACCOUNT\_LOCKED | Account locked due to too many failed login attempts. Retry-After header included. |
| 404 | NOT\_FOUND | Requested resource does not exist. |
| 409 | CONFLICT | Duplicate resource (e.g., email already exists for non-deleted user). |
| 429 | RATE\_LIMITED | Too many requests. Retry-After header included. |
| 500 | INTERNAL\_ERROR | Unexpected server error. Logged for investigation. |

## **6.3 Pagination Contract**

All list endpoints use cursor-based pagination. This ensures consistent performance regardless of dataset size, unlike offset pagination which degrades on large tables.

// Request

GET /api/users?cursor=abc123\&limit=20\&sort=created\_at\&order=desc

// Parameters

cursor: string | null   // Opaque cursor from previous response. null for first page.

limit:  number          // Items per page. Default: 20\. Max: 100\.

sort:   string          // Column to sort by. Default varies per endpoint.

order:  'asc' | 'desc'  // Sort direction. Default: 'desc'.

// Cursor encoding

// Cursor is a base64-encoded JSON of the last row's sort values:

// btoa(JSON.stringify({ created\_at: "2026-02-22T...", id: "uuid" }))

## **6.4 Input Validation**

All inputs are validated with Zod schemas on both client (form) and server (API route). Validation schemas are shared from a single source of truth in lib/validations/.

| Field | Type | Constraints |
| :---- | :---- | :---- |
| name | string | Required. 2-100 characters. Trimmed. |
| email | string | Required. Valid email format (Zod .email()). Lowercased. Max 255 chars. |
| password | string | Required on create. Min 8 chars, 1 uppercase, 1 number, 1 special. |
| role\_id | UUID | Required. Must reference an existing role. |
| department | string | Optional. Max 100 characters. Trimmed. |
| status | enum | Must be one of: active, suspended, deleted. |

# **7\. API Endpoints**

All endpoints follow RESTful conventions under /api/. Protected routes require a valid JWT session. Response format follows the envelope defined in Section 6.1.

## **7.1 Authentication**

| Method | Endpoint | Description | Auth |
| :---- | :---- | :---- | :---- |
| POST | /api/auth/signin | Email/password login via NextAuth. Rate limited: 10/min per IP. | Public |
| POST | /api/auth/signout | Clear JWT cookie on client. Token not revoked server-side (v1). | Required |
| POST | /api/auth/forgot-password | Generate reset token, send email. Rate limited: 3/hour per email. Deletes old tokens for same user. | Public |
| POST | /api/auth/reset-password | Validate token hash, update password, mark token as used. | Public |

## **7.2 Users**

| Method | Endpoint | Description | Permission |
| :---- | :---- | :---- | :---- |
| GET | /api/users | List users (cursor-paginated, ILIKE search on name/email) | users.read |
| GET | /api/users/:id | Get single user details with role info | users.read |
| POST | /api/users | Create new user (Zod-validated) | users.create |
| PATCH | /api/users/:id | Update user details (Zod-validated). Manager: own dept only. | users.update |
| DELETE | /api/users/:id | Soft-delete user (set status='deleted') | users.delete |
| PATCH | /api/users/:id/status | Suspend or activate user. Manager: own dept only. | users.update |

## **7.3 Roles**

| Method | Endpoint | Description | Permission |
| :---- | :---- | :---- | :---- |
| GET | /api/roles | List all roles with permissions | users.read |
| GET | /api/roles/:id | Get role detail with permission matrix | users.read |
| POST | /api/roles | Create custom role | roles.manage |
| PATCH | /api/roles/:id | Update role name/permissions | roles.manage |
| DELETE | /api/roles/:id | Delete custom role (system roles protected) | roles.manage |

**Permission note:** GET endpoints for roles use users.read (not roles.manage) because role names are needed in the user creation form dropdown. Write operations (POST, PATCH, DELETE) require roles.manage.

## **7.4 Audit Logs**

| Method | Endpoint | Description | Permission |
| :---- | :---- | :---- | :---- |
| GET | /api/logs | List logs (cursor-paginated, filterable by date/user/action via indexed columns) | logs.read |

## **7.5 Dashboard**

| Method | Endpoint | Description | Permission |
| :---- | :---- | :---- | :---- |
| GET | /api/dashboard/stats | Summary cards data (counts of user statuses) | dashboard.read |
| GET | /api/dashboard/growth | User growth chart data (last 6 months) | dashboard.read |
| GET | /api/dashboard/activity | Recent 10 log entries | dashboard.read |

## **7.6 Settings**

| Method | Endpoint | Description | Permission |
| :---- | :---- | :---- | :---- |
| GET | /api/settings | Get all settings | settings.manage |
| PATCH | /api/settings/:key | Update a setting value. Invalidates in-memory cache. | settings.manage |

## **7.7 Export**

| Method | Endpoint | Description | Permission |
| :---- | :---- | :---- | :---- |
| GET | /api/export/users | Export user list as CSV (filtered) | users.read |
| GET | /api/export/logs | Export audit logs as CSV (filtered) | logs.read |

**Route collision note:** Export endpoints are under /api/export/ (not /api/users/export) to avoid collision with the /api/users/\[id\] dynamic route in Next.js App Router.

# **8\. Database Schema**

The following tables are implemented via Drizzle ORM with Neon Postgres. Schema migrations are managed by drizzle-kit using the 'migrate' strategy in production (not 'push'). All tables include created\_at with DEFAULT now(). Tables with mutable rows include updated\_at, managed via Drizzle's $onUpdate() helper (Postgres does not auto-update this column).

## **8.1 Users Table**

| Column | Type | Constraints | Description |
| :---- | :---- | :---- | :---- |
| id | UUID | PK, DEFAULT gen\_random\_uuid() | Unique user identifier |
| name | VARCHAR(100) | NOT NULL | Full name (2-100 chars) |
| email | VARCHAR(255) | NOT NULL | Login email (lowercased) |
| password\_hash | TEXT | NULLABLE | Bcrypt hash. Null for OAuth-only users. |
| avatar\_url | TEXT | NULLABLE | Profile picture URL |
| role\_id | UUID | FK \-\> roles.id, NOT NULL | Assigned role |
| department | VARCHAR(100) | NULLABLE | Department for Manager scoping (see Section 2.4) |
| status | VARCHAR(20) | DEFAULT 'active', NOT NULL | active | suspended | deleted |
| last\_login\_at | TIMESTAMPTZ | NULLABLE | Last successful login |
| login\_attempts | INTEGER | DEFAULT 0 | Failed login counter (reset on success) |
| locked\_until | TIMESTAMPTZ | NULLABLE | Account lock expiry |
| created\_at | TIMESTAMPTZ | DEFAULT now() | Account creation time |
| updated\_at | TIMESTAMPTZ | DEFAULT now() | Last modification (via ORM $onUpdate) |

**Indexes:** 1\) UNIQUE partial index on email WHERE status \!= 'deleted' (allows re-registration). 2\) Index on department for Manager scoping queries. 3\) Index on status for filtered listing.

## **8.2 Roles Table**

| Column | Type | Constraints | Description |
| :---- | :---- | :---- | :---- |
| id | UUID | PK, DEFAULT gen\_random\_uuid() | Unique role identifier |
| name | VARCHAR(50) | UNIQUE, NOT NULL | Role name (e.g., Super Admin) |
| description | TEXT | NULLABLE | Role description |
| permissions | JSONB | NOT NULL, DEFAULT '\[\]' | Permission set as JSON string array |
| is\_system | BOOLEAN | DEFAULT false | True for default roles (non-deletable) |
| created\_at | TIMESTAMPTZ | DEFAULT now() | Role creation time |
| updated\_at | TIMESTAMPTZ | DEFAULT now() | Last modification |

## **8.3 Audit Logs Table**

| Column | Type | Constraints | Description |
| :---- | :---- | :---- | :---- |
| id | UUID | PK, DEFAULT gen\_random\_uuid() | Unique log entry ID |
| actor\_id | UUID | FK \-\> users.id, NULLABLE | User who performed action (null for pre-auth events) |
| actor\_email | VARCHAR(255) | NULLABLE | Email of actor (for failed logins where user is unauthenticated) |
| action | VARCHAR(50) | NOT NULL | Action type (see Section 4.5 for full list) |
| target\_type | VARCHAR(50) | NOT NULL | Entity type (user, role, setting, auth) |
| target\_id | UUID | NULLABLE | ID of affected entity |
| details | JSONB | NULLABLE | Structured context per action type (see Section 4.5) |
| ip\_address | INET | NULLABLE | Request IP address |
| created\_at | TIMESTAMPTZ | DEFAULT now() | Log entry timestamp (immutable) |

**Indexes:** 1\) Composite on (created\_at DESC, id DESC) for cursor-based pagination. 2\) Index on action for filter queries. 3\) Index on actor\_id for user-specific log lookups. 4\) Index on target\_type for entity-based filtering.

## **8.4 Password Reset Tokens Table**

| Column | Type | Constraints | Description |
| :---- | :---- | :---- | :---- |
| id | UUID | PK, DEFAULT gen\_random\_uuid() | Token record ID |
| user\_id | UUID | FK \-\> users.id, NOT NULL | User requesting reset |
| token\_hash | TEXT | NOT NULL | SHA-256 hash of reset token (never store plaintext) |
| expires\_at | TIMESTAMPTZ | NOT NULL | Token expiry (1 hour from creation) |
| used\_at | TIMESTAMPTZ | NULLABLE | When the token was consumed (prevents reuse) |
| created\_at | TIMESTAMPTZ | DEFAULT now() | Token creation time |

**Cleanup:** When a new reset token is created for a user, all existing tokens for that user\_id are deleted (DELETE WHERE user\_id \= ?). This prevents token accumulation and ensures only the latest token is valid.

## **8.5 Sessions Table**

Since the application uses JWT session strategy (not database sessions), NextAuth does not require a sessions table. Session state is encoded in the JWT token and validated on each request. This eliminates database lookups per request and works well with serverless infrastructure. Note: JWTs cannot be revoked server-side in v1 (see FR-AUTH-09). Server-side token blacklisting is a v2 consideration.

## **8.6 Settings Table**

| Column | Type | Constraints | Description |
| :---- | :---- | :---- | :---- |
| id | UUID | PK, DEFAULT gen\_random\_uuid() | Setting entry ID |
| key | VARCHAR(100) | UNIQUE, NOT NULL | Setting key (e.g., session\_timeout) |
| value | JSONB | NOT NULL | Setting value |
| updated\_by | UUID | FK \-\> users.id, NULLABLE | Last user who changed it. Nullable for seed-inserted defaults where no user context exists. |
| updated\_at | TIMESTAMPTZ | DEFAULT now() | Last modification time |

# **9\. Page Structure & Navigation**

## **9.1 Application Layout**

The application uses a persistent sidebar layout with the following structure:

* Left Sidebar (240px, dark green \#2D3B2D): Logo, navigation links (Dashboard, Users, Roles, Logs, Settings), user profile at bottom

* Top Bar: Page title, breadcrumbs, global search input

* Main Content Area: Cream background (\#F5F0E8), page-specific content

**Note:** The notification bell is excluded from v1. Real-time notifications require WebSocket infrastructure not in the current stack. It is a v2 consideration.

## **9.2 Pages**

| Route | Page | Description |
| :---- | :---- | :---- |
| /login | Login | Email/password form, Google OAuth button, forgot password link. Cream background, centered card. |
| /forgot-password | Forgot Password | Email input, sends reset link. Same visual style as login. |
| /reset-password | Reset Password | New password input with token validation. Redirects to login on success. |
| / | Dashboard | Summary cards, charts, recent activity table. Requires dashboard.read. |
| /users | User Management | Cursor-paginated, searchable (ILIKE), sortable user table with action buttons. |
| /users/new | Create User | Form: name, email, role, department. Zod-validated. |
| /users/\[id\] | User Detail | Profile card, inline edit form, activity history for this user. |
| /roles | Role Management | List of roles with permission matrices. |
| /roles/new | Create Role | Role name, description, permission checkboxes. |
| /roles/\[id\] | Role Detail | View/edit role permissions. Requires roles.manage for edit, users.read for view. |
| /logs | Audit Logs | Cursor-paginated log table with date range, user, action type filters. |
| /settings | Settings | System configuration form (Super Admin only). |

# **10\. Project Structure**

The project follows Next.js 14 App Router conventions with standalone output mode for CranL deployment:

nexadmin/

  src/

    app/

      (auth)/

        login/page.tsx

        forgot-password/page.tsx

        reset-password/page.tsx

      (dashboard)/

        layout.tsx               \# Sidebar \+ top bar layout

        page.tsx                 \# Dashboard home

        users/

          page.tsx               \# User list

          new/page.tsx           \# Create user

          \[id\]/page.tsx          \# User detail/edit

        roles/

          page.tsx               \# Role list

          new/page.tsx           \# Create role

          \[id\]/page.tsx          \# Role detail/edit

        logs/page.tsx            \# Audit logs

        settings/page.tsx        \# System settings

      api/

        auth/\[...nextauth\]/route.ts

        auth/forgot-password/route.ts

        auth/reset-password/route.ts

        users/route.ts           \# GET (list), POST (create)

        users/\[id\]/route.ts      \# GET, PATCH, DELETE

        users/\[id\]/status/route.ts  \# PATCH (suspend/activate)

        roles/route.ts

        roles/\[id\]/route.ts

        logs/route.ts

        dashboard/stats/route.ts

        dashboard/growth/route.ts

        dashboard/activity/route.ts

        settings/route.ts

        settings/\[key\]/route.ts

        export/users/route.ts    \# CSV export (avoids \[id\] collision)

        export/logs/route.ts     \# CSV export

    components/

      ui/                        \# shadcn/ui components

      layout/                    \# Sidebar, TopBar, Breadcrumbs

      users/                     \# UserTable, UserForm, UserCard

      roles/                     \# RoleTable, PermissionMatrix

      dashboard/                 \# StatCard, Charts

    lib/

      db/

        schema.ts                \# Drizzle schema definitions

        index.ts                 \# Neon connection \+ Drizzle client

        seed.ts                  \# Seed: 1 Super Admin, 4 roles, 50 users

        migrations/              \# drizzle-kit generated migrations

      auth.ts                    \# NextAuth config (JWT strategy)

      permissions.ts             \# RBAC helpers \+ route permission map

      validations/               \# Shared Zod schemas

        user.ts

        role.ts

        auth.ts

      utils.ts                   \# Shared utilities

      audit.ts                   \# Audit log helper (logAction())

    middleware.ts                 \# Auth \+ RBAC \+ CORS route protection

  drizzle.config.ts

  tailwind.config.ts

  next.config.js                 \# output: 'standalone' for CranL

  Dockerfile                     \# Multi-stage build (see Section 11.4)

  .dockerignore

  .env.local                     \# Local dev only (not committed)

# **11\. Deployment**

## **11.1 Platform: CranL (cranl.com)**

NexAdmin is deployed on CranL, a PaaS platform that provides managed infrastructure with GitHub integration, free CDN, SSL certificates, and DDoS protection.

## **11.2 Deployment Architecture**

* Application: Next.js 14 in standalone output mode, deployed via GitHub integration (push-to-deploy)

* Database: Neon serverless Postgres (external, not CranL managed DB) connected via DATABASE\_URL environment variable

* CDN: CranL built-in CDN for static assets and edge caching

* SSL: Automatic HTTPS via CranL free SSL certificates

* Domain: Custom domain configured via CranL dashboard

## **11.3 Environment Variables**

All secrets are configured via CranL dashboard, never committed to the repository:

| Variable | Description | Example |
| :---- | :---- | :---- |
| DATABASE\_URL | Neon Postgres connection string (pooled) | postgresql://user:pass@ep-xxx.neon.tech/nexadmin?sslmode=require |
| NEXTAUTH\_SECRET | Random string for JWT signing (min 32 chars) | Generated via: openssl rand \-base64 32 |
| NEXTAUTH\_URL | Application public URL (also used for CORS origin) | https://nexadmin.cranl.com |
| GOOGLE\_CLIENT\_ID | Google OAuth client ID | xxx.apps.googleusercontent.com |
| GOOGLE\_CLIENT\_SECRET | Google OAuth client secret | (from Google Cloud Console) |
| RESEND\_API\_KEY | Resend email API key | re\_xxx |
| APP\_URL | Public URL for email links | https://nexadmin.cranl.com |

## **11.4 Build & Deploy Configuration**

Next.js configuration for CranL compatibility:

// next.config.js

module.exports \= {

  output: 'standalone',  // Required for non-Vercel PaaS deployment

  images: {

    unoptimized: true,   // CranL handles CDN caching

  },

};

Dockerfile for CranL container deployment:

\# ── Stage 1: Install dependencies ──

FROM node:20-alpine AS deps

WORKDIR /app

COPY package.json package-lock.json ./

RUN npm ci \--only=production

\# ── Stage 2: Build application ──

FROM node:20-alpine AS builder

WORKDIR /app

COPY \--from=deps /app/node\_modules ./node\_modules

COPY . .

RUN npm run build

\# ── Stage 3: Production image ──

FROM node:20-alpine AS runner

WORKDIR /app

ENV NODE\_ENV=production

ENV PORT=3000

RUN addgroup \--system \--gid 1001 nodejs

RUN adduser \--system \--uid 1001 nextjs

COPY \--from=builder /app/public ./public

COPY \--from=builder \--chown=nextjs:nodejs /app/.next/standalone ./

COPY \--from=builder \--chown=nextjs:nodejs /app/.next/static ./.next/static

USER nextjs

EXPOSE 3000

CMD \["node", "server.js"\]

CranL deployment steps:

* 1\. Connect GitHub repository to CranL project

* 2\. CranL auto-detects Dockerfile and builds the container image

* 3\. Configure environment variables in CranL dashboard

* 4\. Push to main branch triggers automatic build and zero-downtime deployment

* 5\. Run database migration as a one-time job: npx drizzle-kit migrate

## **11.5 Database Migrations**

Schema migrations are managed via drizzle-kit:

* Development: drizzle-kit push (fast iteration, no migration files)

* Production: drizzle-kit generate \+ drizzle-kit migrate (versioned, auditable)

* Migration files committed to source control in lib/db/migrations/

* Migrations run manually or via CranL one-time job before deployment

# **12\. Seed Data**

The seed script (lib/db/seed.ts) populates the database with demo data for development and testing:

| Entity | Count | Details |
| :---- | :---- | :---- |
| Roles | 4 | Super Admin (all 8 permissions), Admin (all except settings.manage and roles.manage), Manager (users.read, users.update, dashboard.read), Viewer (users.read, dashboard.read). All marked is\_system=true. Must match Section 2.3 matrix. |
| Super Admin User | 1 | Email: admin@nexadmin.com, Password: Admin@123456, Role: Super Admin, Department: null |
| Users | 50 | Randomized names, emails, roles, departments. Mix of active (40), suspended (8), deleted (2). |
| Departments | 5 | Engineering, Design, Marketing, Sales, Operations |
| Audit Logs | 200 | Mix of auth events and CRUD operations distributed across last 30 days |
| Settings | 4 | session\_timeout: 86400, default\_role: (Viewer role UUID), org\_name: NexAdmin, email\_notifications: true |

# **13\. Development Timeline**

Estimated 4-week development cycle built with Cursor IDE:

| Week | Phase | Deliverables |
| :---- | :---- | :---- |
| Week 1 | Foundation | Project setup, Neon DB \+ Drizzle schema \+ migrations, NextAuth (JWT strategy \+ credentials \+ Google OAuth), login/forgot-password/reset-password pages, middleware (auth \+ RBAC \+ CORS), base layout with sidebar, Zod validation schemas, API response envelope, Dockerfile |
| Week 2 | Core Features | User CRUD (cursor-paginated list, ILIKE search, create, edit, soft-delete, suspend), role management with permission matrix \+ detail page, RBAC enforcement on API routes, Manager department scoping, audit log helper with typed detail schemas |
| Week 3 | Logging & Dashboard | Audit log system (auto-logging middleware), log viewer with cursor pagination \+ indexed column filters, dashboard with stat cards and Recharts, loading/empty/error states for all pages |
| Week 4 | Polish & Deploy | Settings page with cache invalidation, CSV export, seed script, responsive tweaks, error handling, CranL deployment \+ CI/CD, documentation |

# **14\. Acceptance Criteria**

Each criterion is binary pass/fail, testable without ambiguity:

1. A user can login with email/password and receive a valid JWT session. Incorrect credentials return a 401 with UNAUTHORIZED error code.

2. A user can login with Google OAuth and be assigned the default role from settings.

3. After 5 failed login attempts, the account is locked for 15 minutes. A 6th attempt returns 403 with ACCOUNT\_LOCKED code.

4. Logout clears the JWT cookie. Subsequent requests to protected endpoints return 401\.

5. Forgot password sends a reset email. Using the link allows setting a new password. The same link cannot be reused.

6. An Admin can create a user. The new user appears in the user table. An audit log entry is created with action 'user.create' and correct details schema.

7. An Admin can soft-delete a user. The user disappears from the default list. A new user can register with the same email.

8. A Manager with department='Engineering' can edit an Engineering user. Attempting to edit a Marketing user returns 403 FORBIDDEN.

9. A Manager with department=NULL cannot edit any user. PATCH returns 403\.

10. A Viewer accessing /api/users with POST method receives a 403 FORBIDDEN response.

11. GET /api/roles and GET /api/roles/:id are accessible with users.read permission. POST/PATCH/DELETE require roles.manage.

12. Audit log page loads with cursor-based pagination. Filtering by action type uses indexed queries and returns within 500ms.

13. Dashboard Total Users card matches COUNT(\*) FROM users WHERE status \!= 'deleted'.

14. All form inputs show inline Zod validation errors on invalid submission. API returns 400 with per-field error details.

15. The application is deployed on CranL and accessible via HTTPS with valid SSL certificate.

16. All pages render loading skeletons while data is fetching and empty states when no data exists.

17. CORS headers only allow requests from the configured NEXTAUTH\_URL origin. Cross-origin requests from other domains are rejected.

# **15\. V2 Considerations**

The following features are intentionally excluded from v1 to maintain scope but are documented for future planning:

* Server-side JWT revocation via token blacklist table (enables true logout, forced session termination)

* Multi-Factor Authentication (MFA) via TOTP or SMS

* Real-time notifications via WebSocket (notification bell in top bar)

* Teams/Groups table for more granular organizational scoping beyond departments

* Full-text search on audit logs via Postgres tsvector indexing

* Immediate settings propagation via in-memory pub/sub (replacing 5-minute TTL cache)

* Dark mode toggle as user preference

* API key management for external integrations

* SSO integration (SAML, LDAP)

* Mobile responsive layout (below 1024px)