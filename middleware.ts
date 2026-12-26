import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { CANONICAL_REDIRECT_STATUS, canonicalRedirectUrl } from '@/lib/site-url';

export function middleware(request: NextRequest) {
  const forwardedHost = request.headers.get('x-forwarded-host')?.split(',')[0].trim();
  const requestHost = forwardedHost || request.headers.get('host') || request.nextUrl.host;
  const destination = canonicalRedirectUrl(request.nextUrl, requestHost);

  if (destination) return NextResponse.redirect(destination, CANONICAL_REDIRECT_STATUS);

  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
