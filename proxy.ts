import { withAuth } from 'next-auth/middleware';
import { NextResponse } from 'next/server';

export default withAuth(function middleware(req) {
  const { pathname } = req.nextUrl;
  const token = req.nextauth.token;
  if (pathname.startsWith('/api/')) {
    // Route handlers check league and object permissions. Temporary identities
    // never manage accounts, rosters, team memberships or league settings.
    const write = !['GET', 'HEAD'].includes(req.method);
    const restricted = token?.isGuest || token?.isRoster;
    if (restricted && write && !pathname.startsWith('/api/auth/') && pathname !== '/api/roster' &&
        (token.isGuest || !pathname.startsWith('/api/sessions') || (req.method === 'DELETE' && /^\/api\/sessions\/[^/]+\/?$/.test(pathname)))) {
      return NextResponse.json({ error: 'Access denied' }, { status: 403 });
    }
    return NextResponse.next();
  }
  return NextResponse.next();
}, {
  pages: { signIn: '/login' },
  callbacks: { authorized: ({ token, req }) => req.nextUrl.pathname.startsWith('/api/') || !!token },
});

export const config = { matcher: ['/((?!_next/static|_next/image|favicon.ico|icon.svg|fonts/|login|signup|share).*)'] };
