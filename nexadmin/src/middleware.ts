import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { checkRouteAccess } from '@/lib/permissions';
import type { Permission } from '@/lib/validations/role';

// ─── Public paths (no auth required) ───────────────────

const PUBLIC_PATHS = ['/login', '/forgot-password', '/reset-password', '/api/auth'];
const PUBLIC_API_PATHS = ['/api/auth/forgot-password', '/api/auth/reset-password'];

function isPublicPath(pathname: string): boolean {
  return PUBLIC_PATHS.some((p) => pathname.startsWith(p)) ||
    PUBLIC_API_PATHS.some((p) => pathname === p);
}

// ─── Static asset matcher ──────────────────────────────

function isStaticAsset(pathname: string): boolean {
  return (
    pathname.startsWith('/_next/') ||
    pathname.startsWith('/favicon.ico') ||
    pathname.startsWith('/images/') ||
    /\.(svg|png|jpg|jpeg|gif|webp|ico|css|js|woff2?)$/.test(pathname)
  );
}

// ─── CORS headers (SRS 5.2) ───────────────────────────
// Only the application origin is allowed. No wildcard origins.

function getCorsHeaders(): Record<string, string> {
  const origin = process.env.NEXTAUTH_URL ?? process.env.AUTH_URL ?? '';
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Credentials': 'true',
    'Access-Control-Max-Age': '86400',
  };
}

function applyCorsHeaders(response: NextResponse): NextResponse {
  const headers = getCorsHeaders();
  for (const [key, value] of Object.entries(headers)) {
    response.headers.set(key, value);
  }
  return response;
}

// ─── JSON error response helper ────────────────────────

function jsonError(
  code: string,
  message: string,
  status: number,
): NextResponse {
  const body = {
    success: false,
    error: { code, message },
  };
  const response = NextResponse.json(body, { status });
  return applyCorsHeaders(response);
}

// ─── Middleware ─────────────────────────────────────────

export default auth((req) => {
  const { pathname } = req.nextUrl;
  const method = req.method;

  // Skip static assets
  if (isStaticAsset(pathname)) {
    return NextResponse.next();
  }

  // CORS preflight
  if (method === 'OPTIONS') {
    const response = new NextResponse(null, { status: 204 });
    return applyCorsHeaders(response);
  }

  const isApi = pathname.startsWith('/api/');
  const response = NextResponse.next();
  applyCorsHeaders(response);

  // Public paths: allow through
  if (isPublicPath(pathname)) {
    // Redirect logged-in users away from /login
    if (pathname.startsWith('/login') && req.auth?.user) {
      return NextResponse.redirect(new URL('/', req.nextUrl));
    }
    return response;
  }

  // ─── Authentication check ────────────────────────────
  const session = req.auth;

  if (!session?.user) {
    if (isApi) {
      return jsonError('UNAUTHORIZED', 'Authentication required', 401);
    }
    const loginUrl = new URL('/login', req.nextUrl);
    loginUrl.searchParams.set('callbackUrl', pathname);
    return NextResponse.redirect(loginUrl);
  }

  // ─── RBAC permission check (API routes only) ─────────
  if (isApi) {
    const userPermissions = (session.user as { permissions?: Permission[] }).permissions ?? [];
    const { allowed, required } = checkRouteAccess(userPermissions, pathname, method);

    if (!allowed) {
      return jsonError(
        'FORBIDDEN',
        `Missing permission: ${required}`,
        403,
      );
    }
  }

  return response;
});

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
