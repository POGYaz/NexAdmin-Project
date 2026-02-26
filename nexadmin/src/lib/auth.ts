import NextAuth from 'next-auth';
import Credentials from 'next-auth/providers/credentials';
import { compare } from 'bcryptjs';
import { eq, and, ne } from 'drizzle-orm';
import { db } from '@/lib/db';
import { users, roles } from '@/lib/db/schema';
import type { Permission } from '@/lib/validations/role';

const LOCK_DURATION_MS = 15 * 60 * 1000; // 15 minutes
const MAX_LOGIN_ATTEMPTS = 5;
const DEFAULT_SESSION_MAX_AGE = 24 * 60 * 60; // 24 hours in seconds

declare module 'next-auth' {
  interface Session {
    user: {
      id: string;
      name: string;
      email: string;
      role: string;
      permissions: Permission[];
      department: string | null;
      image?: string | null;
    };
  }

  interface User {
    role: string;
    permissions: Permission[];
    department: string | null;
  }
}

declare module '@auth/core/jwt' {
  interface JWT {
    id: string;
    role: string;
    permissions: Permission[];
    department: string | null;
  }
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  session: { strategy: 'jwt', maxAge: DEFAULT_SESSION_MAX_AGE },
  pages: {
    signIn: '/login',
  },
  providers: [
    Credentials({
      credentials: {
        email: { label: 'Email', type: 'email' },
        password: { label: 'Password', type: 'password' },
      },
      async authorize(credentials) {
        const email = (credentials.email as string | undefined)?.toLowerCase();
        const password = credentials.password as string | undefined;
        if (!email || !password) return null;

        const [user] = await db
          .select({
            id: users.id,
            name: users.name,
            email: users.email,
            passwordHash: users.passwordHash,
            status: users.status,
            department: users.department,
            loginAttempts: users.loginAttempts,
            lockedUntil: users.lockedUntil,
            roleId: users.roleId,
            avatarUrl: users.avatarUrl,
          })
          .from(users)
          .where(and(eq(users.email, email), ne(users.status, 'deleted')))
          .limit(1);

        if (!user || !user.passwordHash) return null;

        if (user.status === 'suspended') return null;

        // FR-AUTH-05: account lockout check
        if (user.lockedUntil && new Date(user.lockedUntil) > new Date()) {
          return null;
        }

        const passwordValid = await compare(password, user.passwordHash);

        if (!passwordValid) {
          const newAttempts = user.loginAttempts + 1;
          const lockUntil =
            newAttempts >= MAX_LOGIN_ATTEMPTS
              ? new Date(Date.now() + LOCK_DURATION_MS)
              : null;

          await db
            .update(users)
            .set({
              loginAttempts: newAttempts,
              lockedUntil: lockUntil,
            })
            .where(eq(users.id, user.id));

          return null;
        }

        // Successful login: reset attempts, update last login
        await db
          .update(users)
          .set({
            loginAttempts: 0,
            lockedUntil: null,
            lastLoginAt: new Date(),
          })
          .where(eq(users.id, user.id));

        const [role] = await db
          .select({ name: roles.name, permissions: roles.permissions })
          .from(roles)
          .where(eq(roles.id, user.roleId))
          .limit(1);

        return {
          id: user.id,
          name: user.name,
          email: user.email,
          image: user.avatarUrl,
          role: role?.name ?? 'Viewer',
          permissions: (role?.permissions ?? []) as Permission[],
          department: user.department,
        };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id!;
        token.role = user.role;
        token.permissions = user.permissions;
        token.department = user.department;
      }
      return token;
    },
    async session({ session, token }) {
      session.user.id = token.id;
      session.user.role = token.role;
      session.user.permissions = token.permissions;
      session.user.department = token.department;
      return session;
    },
    authorized({ auth: session }) {
      return !!session;
    },
  },
});
