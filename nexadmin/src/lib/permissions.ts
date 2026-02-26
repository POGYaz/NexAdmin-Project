import type { Permission } from '@/lib/validations/role';

// ─── Route → Permission Map ────────────────────────────
// FR-AUTH-08: middleware extracts permissions from JWT and validates against this map.

type HttpMethod = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';

interface RouteRule {
  permission: Permission;
  methods?: HttpMethod[];
}

export const ROUTE_PERMISSION_MAP: Record<string, RouteRule[]> = {
  '/api/users': [
    { permission: 'users.read', methods: ['GET'] },
    { permission: 'users.create', methods: ['POST'] },
  ],
  '/api/users/:id': [
    { permission: 'users.read', methods: ['GET'] },
    { permission: 'users.update', methods: ['PATCH'] },
    { permission: 'users.delete', methods: ['DELETE'] },
  ],
  '/api/users/:id/status': [
    { permission: 'users.update', methods: ['PATCH'] },
  ],
  '/api/roles': [
    { permission: 'users.read', methods: ['GET'] },
    { permission: 'roles.manage', methods: ['POST'] },
  ],
  '/api/roles/:id': [
    { permission: 'users.read', methods: ['GET'] },
    { permission: 'roles.manage', methods: ['PATCH', 'DELETE'] },
  ],
  '/api/logs': [
    { permission: 'logs.read', methods: ['GET'] },
  ],
  '/api/dashboard/stats': [
    { permission: 'dashboard.read', methods: ['GET'] },
  ],
  '/api/dashboard/growth': [
    { permission: 'dashboard.read', methods: ['GET'] },
  ],
  '/api/dashboard/activity': [
    { permission: 'dashboard.read', methods: ['GET'] },
  ],
  '/api/settings': [
    { permission: 'settings.manage', methods: ['GET'] },
  ],
  '/api/settings/:key': [
    { permission: 'settings.manage', methods: ['PATCH'] },
  ],
  '/api/export/users': [
    { permission: 'users.read', methods: ['GET'] },
  ],
  '/api/export/logs': [
    { permission: 'logs.read', methods: ['GET'] },
  ],
};

// ─── Permission Check ──────────────────────────────────

export function hasPermission(
  userPermissions: Permission[],
  required: Permission,
): boolean {
  return userPermissions.includes(required);
}

// ─── Route Permission Resolver ─────────────────────────
// Converts "/api/users/abc-123" to "/api/users/:id" for matching.

function normalizeRoute(pathname: string): string {
  const UUID_RE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;
  return pathname
    .split('/')
    .map((segment) => (UUID_RE.test(segment) ? ':id' : segment))
    .join('/');
}

export function getRequiredPermission(
  pathname: string,
  method: string,
): Permission | null {
  const normalizedPath = normalizeRoute(pathname);
  const rules = ROUTE_PERMISSION_MAP[normalizedPath];
  if (!rules) return null;

  const upperMethod = method.toUpperCase() as HttpMethod;
  for (const rule of rules) {
    if (!rule.methods || rule.methods.includes(upperMethod)) {
      return rule.permission;
    }
  }
  return null;
}

export function checkRouteAccess(
  userPermissions: Permission[],
  pathname: string,
  method: string,
): { allowed: boolean; required: Permission | null } {
  const required = getRequiredPermission(pathname, method);
  if (!required) return { allowed: true, required: null };
  return { allowed: hasPermission(userPermissions, required), required };
}

// ─── Manager Department Scoping (Section 2.4) ──────────

interface ManagerScopeContext {
  actorRole: string;
  actorDepartment: string | null;
  targetDepartment: string | null;
}

/**
 * Checks whether a Manager-role user is allowed to edit the target user.
 * Rules from SRS Section 2.4:
 * - Manager can only edit users in their own department.
 * - Manager with NULL department cannot edit anyone.
 * - Target with NULL department can only be edited by Admin/Super Admin.
 * - Non-Manager roles bypass this check entirely.
 */
export function canManagerEditUser(ctx: ManagerScopeContext): boolean {
  if (ctx.actorRole !== 'Manager') return true;
  if (!ctx.actorDepartment) return false;
  if (!ctx.targetDepartment) return false;
  return ctx.actorDepartment === ctx.targetDepartment;
}

// ─── Role Escalation Prevention (FR-RBAC-05) ───────────

/**
 * Prevents a user from assigning a role whose permissions
 * exceed their own. Returns true if the assignment is safe.
 */
export function canAssignPermissions(
  actorPermissions: Permission[],
  targetPermissions: Permission[],
): boolean {
  return targetPermissions.every((p) => actorPermissions.includes(p));
}
