import { NextResponse, type NextRequest } from "next/server";

/**
 * Proxy (formerly "middleware" in older Next.js versions).
 * Fast, optimistic check: send visitors without a session cookie to /login.
 * Real verification (signature, role, tenant) happens in the API and server code.
 */
export function proxy(request: NextRequest) {
  const hasSession = request.cookies.has("opsora_session");
  if (!hasSession) {
    const url = new URL("/login", request.url);
    url.searchParams.set("next", request.nextUrl.pathname);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  // App pages only — not the API (it answers 401 itself), login, static files or icons.
  matcher: ["/dashboard/:path*", "/shifts/:path*", "/attendance/:path*", "/people/:path*", "/insights/:path*", "/academy/:path*", "/connect/:path*", "/pulse/:path*", "/automations/:path*", "/settings/:path*", "/tasks/:path*", "/chat/:path*", "/tickets/:path*"],
};
