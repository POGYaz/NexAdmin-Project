'use client';

import { Suspense, useState } from 'react';
import { signIn } from 'next-auth/react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { signInSchema } from '@/lib/validations/auth';

export default function LoginPage() {
  return (
    <Suspense fallback={<LoginSkeleton />}>
      <LoginForm />
    </Suspense>
  );
}

function LoginSkeleton() {
  return (
    <div className="rounded-card border border-border bg-surface p-8 shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
      <div className="mb-8 text-center">
        <div className="mx-auto h-8 w-40 animate-pulse rounded bg-subtle" />
        <div className="mx-auto mt-3 h-4 w-48 animate-pulse rounded bg-subtle" />
      </div>
      <div className="space-y-5">
        <div><div className="mb-1.5 h-3 w-10 animate-pulse rounded bg-subtle" /><div className="h-10 animate-pulse rounded-input bg-subtle" /></div>
        <div><div className="mb-1.5 h-3 w-16 animate-pulse rounded bg-subtle" /><div className="h-10 animate-pulse rounded-input bg-subtle" /></div>
        <div className="h-10 animate-pulse rounded-input bg-subtle" />
      </div>
    </div>
  );
}

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const callbackUrl = searchParams.get('callbackUrl') ?? '/';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [globalError, setGlobalError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrors({});
    setGlobalError('');

    const parsed = signInSchema.safeParse({ email, password });
    if (!parsed.success) {
      const fieldErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as string;
        if (!fieldErrors[key]) fieldErrors[key] = issue.message;
      }
      setErrors(fieldErrors);
      return;
    }

    setLoading(true);

    const result = await signIn('credentials', {
      email: parsed.data.email,
      password: parsed.data.password,
      redirect: false,
    });

    setLoading(false);

    if (result?.error) {
      setGlobalError('Invalid email or password');
      return;
    }

    router.push(callbackUrl);
    router.refresh();
  }

  return (
    <div className="rounded-card border border-border bg-surface p-8 shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
      <div className="mb-8 text-center">
        <h1 className="text-[28px] font-bold text-foreground">NexAdmin</h1>
        <p className="mt-2 text-sm text-secondary">Sign in to your account</p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">
        {globalError && (
          <div className="rounded-input border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
            {globalError}
          </div>
        )}

        <div>
          <label htmlFor="email" className="mb-1.5 block text-xs font-medium text-secondary">
            Email
          </label>
          <input
            id="email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            autoComplete="email"
            className={`w-full rounded-input border bg-surface px-3 py-2.5 text-sm text-foreground outline-none transition-colors placeholder:text-secondary/50 focus:border-accent-hover ${
              errors.email ? 'border-destructive' : 'border-border'
            }`}
          />
          {errors.email && (
            <p className="mt-1.5 text-xs text-destructive">{errors.email}</p>
          )}
        </div>

        <div>
          <label htmlFor="password" className="mb-1.5 block text-xs font-medium text-secondary">
            Password
          </label>
          <input
            id="password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            autoComplete="current-password"
            className={`w-full rounded-input border bg-surface px-3 py-2.5 text-sm text-foreground outline-none transition-colors placeholder:text-secondary/50 focus:border-accent-hover ${
              errors.password ? 'border-destructive' : 'border-border'
            }`}
          />
          {errors.password && (
            <p className="mt-1.5 text-xs text-destructive">{errors.password}</p>
          )}
        </div>

        <button
          type="submit"
          disabled={loading}
          className="w-full rounded-input bg-accent py-2.5 text-sm font-medium text-white transition-colors hover:bg-accent-hover disabled:opacity-60"
        >
          {loading ? 'Signing in...' : 'Sign in'}
        </button>
      </form>

      <p className="mt-6 text-center text-xs text-secondary">
        <Link href="/forgot-password" className="text-accent hover:text-accent-hover">
          Forgot your password?
        </Link>
      </p>
    </div>
  );
}
