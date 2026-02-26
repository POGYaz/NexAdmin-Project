import { z } from 'zod';

export const VALID_PERMISSIONS = [
  'users.read',
  'users.create',
  'users.update',
  'users.delete',
  'roles.manage',
  'logs.read',
  'dashboard.read',
  'settings.manage',
] as const;

export type Permission = (typeof VALID_PERMISSIONS)[number];

const permissionEnum = z.enum(VALID_PERMISSIONS);

export const createRoleSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Role name must be at least 2 characters')
    .max(50, 'Role name must be at most 50 characters'),
  description: z.string().max(500, 'Description must be at most 500 characters').nullish(),
  permissions: z
    .array(permissionEnum)
    .min(1, 'At least one permission is required'),
});

export const updateRoleSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Role name must be at least 2 characters')
    .max(50, 'Role name must be at most 50 characters')
    .optional(),
  description: z.string().max(500, 'Description must be at most 500 characters').nullish(),
  permissions: z
    .array(permissionEnum)
    .min(1, 'At least one permission is required')
    .optional(),
});

export type CreateRoleInput = z.infer<typeof createRoleSchema>;
export type UpdateRoleInput = z.infer<typeof updateRoleSchema>;
