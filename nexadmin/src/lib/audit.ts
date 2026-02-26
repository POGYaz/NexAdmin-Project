import { db } from '@/lib/db';
import { auditLogs } from '@/lib/db/schema';

// ─── Action Types ──────────────────────────────────────

export const AUDIT_ACTIONS = [
  'user.create',
  'user.update',
  'user.delete',
  'user.suspend',
  'user.activate',
  'role.create',
  'role.update',
  'role.delete',
  'auth.login',
  'auth.login_failed',
  'auth.logout',
  'auth.password_reset_request',
  'auth.password_reset_complete',
  'settings.update',
] as const;

export type AuditAction = (typeof AUDIT_ACTIONS)[number];

// ─── Target Types ──────────────────────────────────────

type TargetTypeMap = {
  'user.create': 'user';
  'user.update': 'user';
  'user.delete': 'user';
  'user.suspend': 'user';
  'user.activate': 'user';
  'role.create': 'role';
  'role.update': 'role';
  'role.delete': 'role';
  'auth.login': 'auth';
  'auth.login_failed': 'auth';
  'auth.logout': 'auth';
  'auth.password_reset_request': 'auth';
  'auth.password_reset_complete': 'auth';
  'settings.update': 'setting';
};

// ─── Typed Details per Action (SRS 4.5) ────────────────

interface FieldChange<T = unknown> {
  old: T;
  new: T;
}

interface UserCreateDetails {
  user_id: string;
  email: string;
  role: string;
}

interface UserUpdateDetails {
  changes: Record<string, FieldChange>;
}

interface UserDeleteDetails {
  email: string;
  was_status: 'active' | 'suspended';
}

interface UserSuspendDetails {
  email: string;
  reason?: string;
}

interface UserActivateDetails {
  email: string;
}

interface RoleCreateDetails {
  role_name: string;
  permissions: string[];
}

interface RoleUpdateDetails {
  changes: Record<string, FieldChange>;
}

interface RoleDeleteDetails {
  role_name: string;
}

interface AuthLoginDetails {
  method: 'credentials' | 'google';
}

interface AuthLoginFailedDetails {
  reason: 'invalid_password' | 'account_locked' | 'user_not_found' | 'user_suspended';
}

interface AuthLogoutDetails {}

interface AuthPasswordResetRequestDetails {
  email: string;
}

interface AuthPasswordResetCompleteDetails {}

interface SettingsUpdateDetails {
  key: string;
  old_value: unknown;
  new_value: unknown;
}

type DetailsMap = {
  'user.create': UserCreateDetails;
  'user.update': UserUpdateDetails;
  'user.delete': UserDeleteDetails;
  'user.suspend': UserSuspendDetails;
  'user.activate': UserActivateDetails;
  'role.create': RoleCreateDetails;
  'role.update': RoleUpdateDetails;
  'role.delete': RoleDeleteDetails;
  'auth.login': AuthLoginDetails;
  'auth.login_failed': AuthLoginFailedDetails;
  'auth.logout': AuthLogoutDetails;
  'auth.password_reset_request': AuthPasswordResetRequestDetails;
  'auth.password_reset_complete': AuthPasswordResetCompleteDetails;
  'settings.update': SettingsUpdateDetails;
};

// ─── logAction() ───────────────────────────────────────

interface LogActionParams<A extends AuditAction> {
  action: A;
  actorId?: string | null;
  actorEmail?: string | null;
  targetId?: string | null;
  details: DetailsMap[A];
  ipAddress?: string | null;
}

export async function logAction<A extends AuditAction>(
  params: LogActionParams<A>,
): Promise<void> {
  const targetType: string = params.action.split('.')[0] === 'settings'
    ? 'setting'
    : params.action.split('.')[0];

  await db.insert(auditLogs).values({
    actorId: params.actorId ?? null,
    actorEmail: params.actorEmail ?? null,
    action: params.action,
    targetType,
    targetId: params.targetId ?? null,
    details: params.details as Record<string, unknown>,
    ipAddress: params.ipAddress ?? null,
  });
}

// ─── Re-export detail types for use in API routes ──────

export type {
  UserCreateDetails,
  UserUpdateDetails,
  UserDeleteDetails,
  UserSuspendDetails,
  UserActivateDetails,
  RoleCreateDetails,
  RoleUpdateDetails,
  RoleDeleteDetails,
  AuthLoginDetails,
  AuthLoginFailedDetails,
  AuthLogoutDetails,
  AuthPasswordResetRequestDetails,
  AuthPasswordResetCompleteDetails,
  SettingsUpdateDetails,
  FieldChange,
};
