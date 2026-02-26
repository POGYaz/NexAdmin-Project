'use client';

import { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { Check, X } from 'lucide-react';
import { resetPasswordSchema } from '@/lib/validations/auth';

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<ResetSkeleton />}>
      <ResetForm />
    </Suspense>
  );
}

function ResetSkeleton() {
  return (
    <div className="rounded-card border border-border bg-surface p-8 shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
      <div className="mb-8 text-center">
        <div className="mx-auto h-6 w-52 animate-pulse rounded bg-subtle" />
        <div className="mx-auto mt-3 h-4 w-56 animate-pulse rounded bg-subtle" />
      </div>
      <div className="space-y-5">
        <div><div className="mb-1.5 h-3 w-24 animate-pulse rounded bg-subtle" /><div className="h-10 animate-pulse rounded-input bg-subtle" /></div>
        <div><div className="mb-1.5 h-3 w-32 animate-pulse rounded bg-subtle" /><div className="h-10 animate-pulse rounded-input bg-subtle" /></div>
        <div className="h-10 animate-pulse rounded-input bg-subtle" />
      </div>
    </div>
  );
}

function ResetForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get('token') ?? '';

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [globalError, setGlobalError] = useState('');
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrors({});
    setGlobalError('');

    if (password !== confirmPassword) {
      setErrors({ confirmPassword: 'Passwords do not match' });
      return;
    }

    const parsed = resetPasswordSchema.safeParse({ token, password });
    if (!parsed.success) {
      const fieldErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as string;
        if (!fieldErrors[key]) fieldErrors[key] = issue.message;
      }
      if (fieldErrors.token) {
        setGlobalError('Invalid or missing reset token. Please request a new link.');
        return;
      }
      setErrors(fieldErrors);
      return;
    }

    setLoading(true);

    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: parsed.data.token,
          password: parsed.data.password,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        setGlobalError(data.error?.message ?? 'Something went wrong');
        setLoading(false);
        return;
      }

      setSuccess(true);
    } catch {
      setGlobalError('Something went wrong. Please try again.');
    }

    setLoading(false);
  }

  if (!token) {
    return (
      <div className="rounded-card border border-border bg-surface p-8 shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
        <div className="text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-destructive/10">
            <X className="h-6 w-6 text-destructive" />
          </div>
          <h1 className="text-xl font-semibold text-foreground">Invalid link</h1>
          <p className="mt-2 text-sm text-secondary">
            This password reset link is invalid or has expired.
          </p>
          <Link
            href="/forgot-password"
            className="mt-6 inline-block rounded-input bg-accent px-6 py-2.5 text-sm font-medium text-white transition-colors hover:bg-accent-hover"
          >
            Request a new link
          </Link>
        </div>
      </div>
    );
  }

  if (success) {
    return (
      <div className="rounded-card border border-border bg-surface p-8 shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
        <div className="text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-success/10">
            <Check className="h-6 w-6 text-success" />
          </div>
          <h1 className="text-xl font-semibold text-foreground">Password reset</h1>
          <p className="mt-2 text-sm text-secondary">
            Your password has been reset successfully.
          </p>
          <Link
            href="/login"
            className="mt-6 inline-block rounded-input bg-accent px-6 py-2.5 text-sm font-medium text-white transition-colors hover:bg-accent-hover"
          >
            Sign in
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-card border border-border bg-surface p-8 shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
      <div className="mb-8 text-center">
        <h1 className="text-xl font-semibold text-foreground">Reset your password</h1>
        <p className="mt-2 text-sm text-secondary">
          Enter your new password below.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">
        {globalError && (
          <div className="rounded-input border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
            {globalError}
          </div>
        )}

        <div>
          <label htmlFor="password" className="mb-1.5 block text-xs font-medium text-secondary">
            New password
          </label>
          <input
            id="password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            autoComplete="new-password"
            className={`w-full rounded-input border bg-surface px-3 py-2.5 text-sm text-foreground outline-none transition-colors placeholder:text-secondary/50 focus:border-accent-hover ${
              errors.password ? 'border-destructive' : 'border-border'
            }`}
          />
          {errors.password && (
            <p className="mt-1.5 text-xs text-destructive">{errors.password}</p>
          )}
          <p className="mt-1.5 text-xs text-secondary">
            At least 8 characters, 1 uppercase, 1 number, 1 special character.
          </p>
        </div>

        <div>
          <label htmlFor="confirmPassword" className="mb-1.5 block text-xs font-medium text-secondary">
            Confirm password
          </label>
          <input
            id="confirmPassword"
            type="password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="••••••••"
            autoComplete="new-password"
            className={`w-full rounded-input border bg-surface px-3 py-2.5 text-sm text-foreground outline-none transition-colors placeholder:text-secondary/50 focus:border-accent-hover ${
              errors.confirmPassword ? 'border-destructive' : 'border-border'
            }`}
          />
          {errors.confirmPassword && (
            <p className="mt-1.5 text-xs text-destructive">{errors.confirmPassword}</p>
          )}
        </div>

        <button
          type="submit"
          disabled={loading}
          className="w-full rounded-input bg-accent py-2.5 text-sm font-medium text-white transition-colors hover:bg-accent-hover disabled:opacity-60"
        >
          {loading ? 'Resetting...' : 'Reset password'}
        </button>
      </form>

      <p className="mt-6 text-center text-xs text-secondary">
        <Link href="/login" className="text-accent hover:text-accent-hover">
          Back to sign in
        </Link>
      </p>
    </div>
  );
}
