import { z } from 'zod';

const PASSWORD_REGEX = /^(?=.*[A-Z])(?=.*\d)(?=.*[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]).{8,}$/;

const userStatusValues = ['active', 'suspended', 'deleted'] as const;

export const createUserSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(100, 'Name must be at most 100 characters'),
  email: z.string().email('Invalid email address').max(255).transform((v) => v.toLowerCase()),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .regex(PASSWORD_REGEX, 'Password must include 1 uppercase letter, 1 number, and 1 special character'),
  roleId: z.string().uuid('Invalid role ID'),
  department: z.string().trim().max(100, 'Department must be at most 100 characters').nullish(),
});

export const updateUserSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(100, 'Name must be at most 100 characters').optional(),
  email: z.string().email('Invalid email address').max(255).transform((v) => v.toLowerCase()).optional(),
  roleId: z.string().uuid('Invalid role ID').optional(),
  department: z.string().trim().max(100, 'Department must be at most 100 characters').nullish(),
});

export const updateUserStatusSchema = z.object({
  status: z.enum(['active', 'suspended'], {
    error: 'Status must be active or suspended',
  }),
});

export const userListQuerySchema = z.object({
  cursor: z.string().nullish(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  sort: z.enum(['created_at', 'name', 'email']).default('created_at'),
  order: z.enum(['asc', 'desc']).default('desc'),
  search: z.string().max(255).optional(),
  status: z.enum(userStatusValues).optional(),
});

export type CreateUserInput = z.infer<typeof createUserSchema>;
export type UpdateUserInput = z.infer<typeof updateUserSchema>;
export type UpdateUserStatusInput = z.infer<typeof updateUserStatusSchema>;
export type UserListQuery = z.infer<typeof userListQuerySchema>;
