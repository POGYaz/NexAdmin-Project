import { NextResponse } from 'next/server';
import { randomBytes, createHash } from 'crypto';
import { eq, and, ne } from 'drizzle-orm';
import { db } from '@/lib/db';
import { users, passwordResetTokens } from '@/lib/db/schema';
import { forgotPasswordSchema } from '@/lib/validations/auth';
import { logAction } from '@/lib/audit';
import { Resend } from 'resend';

const resend = new Resend(process.env.RESEND_API_KEY);

const TOKEN_EXPIRY_HOURS = 1;

export async function POST(request: Request) {
  try {
    const body = await request.json();

    const parsed = forgotPasswordSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: { code: 'VALIDATION_ERROR', message: 'Invalid input', details: parsed.error.flatten().fieldErrors } },
        { status: 400 },
      );
    }

    const { email } = parsed.data;

    const [user] = await db
      .select({ id: users.id, name: users.name, email: users.email })
      .from(users)
      .where(and(eq(users.email, email), ne(users.status, 'deleted')))
      .limit(1);

    // Always return success to prevent email enumeration (SRS 5.2)
    if (!user) {
      return NextResponse.json({ success: true, data: { message: 'If an account with that email exists, a reset link has been sent.' } });
    }

    // Delete any existing tokens for this user
    await db.delete(passwordResetTokens).where(eq(passwordResetTokens.userId, user.id));

    // Generate a random token and store its SHA-256 hash (SRS 5.2: never store plaintext)
    const rawToken = randomBytes(32).toString('hex');
    const tokenHash = createHash('sha256').update(rawToken).digest('hex');

    await db.insert(passwordResetTokens).values({
      userId: user.id,
      tokenHash,
      expiresAt: new Date(Date.now() + TOKEN_EXPIRY_HOURS * 60 * 60 * 1000),
    });

    const resetUrl = `${process.env.NEXTAUTH_URL}/reset-password?token=${rawToken}`;

    try {
      await resend.emails.send({
        from: process.env.EMAIL_FROM ?? 'NexAdmin <noreply@nexadmin.app>',
        to: user.email,
        subject: 'Reset your NexAdmin password',
        html: `
          <h2>Password Reset</h2>
          <p>Hi ${user.name},</p>
          <p>You requested a password reset. Click the link below to set a new password:</p>
          <p><a href="${resetUrl}">${resetUrl}</a></p>
          <p>This link expires in ${TOKEN_EXPIRY_HOURS} hour(s). If you didn't request this, ignore this email.</p>
        `,
      });
    } catch {
      // Silently fail email — still return success to prevent enumeration
    }

    const ipAddress = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? null;

    await logAction({
      action: 'auth.password_reset_request',
      actorId: user.id,
      actorEmail: user.email,
      targetId: user.id,
      details: { email: user.email },
      ipAddress,
    });

    return NextResponse.json({ success: true, data: { message: 'If an account with that email exists, a reset link has been sent.' } });
  } catch {
    return NextResponse.json(
      { success: false, error: { code: 'INTERNAL_ERROR', message: 'Something went wrong' } },
      { status: 500 },
    );
  }
}
