import { NextResponse } from 'next/server';
import { createHash } from 'crypto';
import { eq, and, gt, isNull } from 'drizzle-orm';
import { hash } from 'bcryptjs';
import { db } from '@/lib/db';
import { users, passwordResetTokens } from '@/lib/db/schema';
import { resetPasswordSchema } from '@/lib/validations/auth';
import { logAction } from '@/lib/audit';

const BCRYPT_ROUNDS = 12;

export async function POST(request: Request) {
  try {
    const body = await request.json();

    const parsed = resetPasswordSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: { code: 'VALIDATION_ERROR', message: 'Invalid input', details: parsed.error.flatten().fieldErrors } },
        { status: 400 },
      );
    }

    const { token, password } = parsed.data;

    // Hash the incoming token and look up the stored hash
    const tokenHash = createHash('sha256').update(token).digest('hex');

    const [resetToken] = await db
      .select({
        id: passwordResetTokens.id,
        userId: passwordResetTokens.userId,
        expiresAt: passwordResetTokens.expiresAt,
      })
      .from(passwordResetTokens)
      .where(
        and(
          eq(passwordResetTokens.tokenHash, tokenHash),
          gt(passwordResetTokens.expiresAt, new Date()),
          isNull(passwordResetTokens.usedAt),
        ),
      )
      .limit(1);

    if (!resetToken) {
      return NextResponse.json(
        { success: false, error: { code: 'VALIDATION_ERROR', message: 'Invalid or expired reset token. Please request a new link.' } },
        { status: 400 },
      );
    }

    const passwordHash = await hash(password, BCRYPT_ROUNDS);

    // Update user password and reset lockout state
    await db
      .update(users)
      .set({
        passwordHash,
        loginAttempts: 0,
        lockedUntil: null,
      })
      .where(eq(users.id, resetToken.userId));

    // Mark token as used
    await db
      .update(passwordResetTokens)
      .set({ usedAt: new Date() })
      .where(eq(passwordResetTokens.id, resetToken.id));

    const ipAddress = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? null;

    await logAction({
      action: 'auth.password_reset_complete',
      actorId: resetToken.userId,
      targetId: resetToken.userId,
      details: {},
      ipAddress,
    });

    return NextResponse.json({ success: true, data: { message: 'Password has been reset successfully.' } });
  } catch {
    return NextResponse.json(
      { success: false, error: { code: 'INTERNAL_ERROR', message: 'Something went wrong' } },
      { status: 500 },
    );
  }
}
