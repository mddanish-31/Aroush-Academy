import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE } from "@/lib/auth/cookie";
import { isPrivateRoutePath, isSiteIndexingEnabled } from "@/lib/seo";

function applyRobotsHeader(response: NextResponse, pathname: string): NextResponse {
  if (!isSiteIndexingEnabled() || isPrivateRoutePath(pathname)) {
    response.headers.set("X-Robots-Tag", "noindex, nofollow");
  }
  return response;
}

export function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname;

  if (process.env.NEXT_PUBLIC_AUTH_MODE !== "server" && process.env.NODE_ENV !== "production") {
    return applyRobotsHeader(NextResponse.next(), pathname);
  }

  if (
    pathname.startsWith("/dashboard") ||
    pathname.startsWith("/cms") ||
    pathname.startsWith("/developer")
  ) {
    const token = request.cookies.get(SESSION_COOKIE)?.value;
    if (!token) {
      return applyRobotsHeader(NextResponse.redirect(new URL("/login", request.url)), pathname);
    }
  }

  return applyRobotsHeader(NextResponse.next(), pathname);
}

export const config = {
  matcher: [
    "/((?!api/|_next/static|_next/image|favicon.ico|.*\\..*).*)",
  ],
};
