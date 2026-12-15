import { auth } from "@/auth";
import { NextResponse } from "next/server";

export const runtime = "nodejs";

export default auth((req) => {
  const isAuthenticated = !!req.auth?.user?.id;
  const { pathname } = req.nextUrl;

  // Allow auth pages, health checks, version, MCP endpoint, public portfolios,
  // and the service worker script (must be served directly; a redirect breaks
  // ServiceWorker registration with a SecurityError).
  const isPublicRoute =
    pathname === "/sw.js" ||
    pathname.startsWith("/settings") ||
    pathname.startsWith("/api/auth") ||
    pathname.startsWith("/api/health") ||
    pathname.startsWith("/api/version") ||
    pathname.startsWith("/api/mcp") ||
    pathname.startsWith("/api/v1") ||
    pathname.startsWith("/portfolio") ||
    pathname.startsWith("/api/portfolio/public");



  if (isPublicRoute) {
    const response = NextResponse.next();
    if (pathname.startsWith("/portfolio/")) {
      response.headers.set("Cache-Control", "no-store, max-age=0");
      response.headers.set("CDN-Cache-Control", "no-store");
    }
    return response;
  }

  // Handle unauthenticated requests
  if (!isAuthenticated) {
    // Return 401 for unauthenticated API requests rather than HTML redirect
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const signInUrl = new URL("/settings", req.url);
    signInUrl.searchParams.set("callbackUrl", pathname);
    return NextResponse.redirect(signInUrl);
  }

  return NextResponse.next();
});

export const config = {
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * - static assets (.svg, .png, .jpg, .jpeg, .gif, .webp, .woff, .woff2, .ttf, .ico)
     */
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|woff|woff2|ttf|ico)$).*)",
  ],
};
