import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE } from "@/lib/auth/cookie";

export function proxy(request: NextRequest) {
  if (process.env.NEXT_PUBLIC_AUTH_MODE !== "server" && process.env.NODE_ENV !== "production") {
    return NextResponse.next();
  }

  if (
    request.nextUrl.pathname.startsWith("/dashboard") ||
    request.nextUrl.pathname.startsWith("/cms") ||
    request.nextUrl.pathname.startsWith("/developer")
  ) {
    const token = request.cookies.get(SESSION_COOKIE)?.value;
    if (!token) {
      return NextResponse.redirect(new URL("/login", request.url));
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!api/auth|_next/static|_next/image|favicon.ico|.*\\..*).*)",
  ],
};
