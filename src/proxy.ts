import { auth } from "@/auth";
import { NextResponse, type NextRequest } from "next/server";
import { publishedProfileExists } from "@/lib/portfolio/publication-status";
import { validateSlug } from "@/lib/portfolio/slug";

function rewriteToFrameworkNotFound(req: NextRequest) {
  const url = req.nextUrl.clone();
  // Deliberately rewrite to an unmatched application route. Routing-level 404
  // handling happens before the root loading shell streams, preserving a real
  // 404 status and the framework-rendered recovery page. Proxy runs on the
  // Next.js Node.js runtime in Next 16; no runtime export is supported here.
  url.pathname = "/__ai-engineer-os-not-found";
  url.search = "";
  const response = NextResponse.rewrite(url);
  response.headers.set("Cache-Control", "no-store, max-age=0");
  response.headers.set("CDN-Cache-Control", "no-store");
  return response;
}

function portfolioUsername(pathname: string): string | null {
  const raw = pathname.slice("/portfolio/".length).split("/")[0] ?? "";
  if (!raw) return null;
  try {
    return decodeURIComponent(raw);
  } catch {
    return null;
  }
}

export default auth(async (req) => {
  const isAuthenticated = !!req.auth?.user?.id;
  const { pathname } = req.nextUrl;

  // Allow auth pages, health checks, version, MCP endpoint, public portfolios,
  // and the service worker script (must be served directly; a redirect breaks
  // ServiceWorker registration with a SecurityError).
  const isPublicRoute =
    // The public CourseEntrance landing page — exact match only, so no
    // private learning surface is exposed by prefix.
    pathname === "/" ||
    pathname === "/sw.js" ||
    pathname.startsWith("/settings") ||
    pathname.startsWith("/api/auth") ||
    pathname.startsWith("/api/health") ||
    pathname.startsWith("/api/version") ||
    pathname.startsWith("/api/mcp") ||
    pathname.startsWith("/api/v1") ||
    pathname.startsWith("/portfolio") ||
    pathname.startsWith("/api/portfolio/public") ||
    // Vercel Web Analytics script and event endpoints: anonymous measurement
    // traffic must reach the platform unchanged. Narrowly scoped — no
    // application route or API surface is exposed by this exclusion.
    pathname.startsWith("/_vercel/insights");



  if (pathname.startsWith("/portfolio/")) {
    const username = portfolioUsername(pathname);
    const validation = username ? validateSlug(username) : { valid: false, normalized: null };
    if (!username || !validation.valid) return rewriteToFrameworkNotFound(req);
    try {
      if (!(await publishedProfileExists(validation.normalized ?? username))) {
        return rewriteToFrameworkNotFound(req);
      }
    } catch {
      return rewriteToFrameworkNotFound(req);
    }
  }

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
