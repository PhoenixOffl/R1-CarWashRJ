import { NextResponse, type NextRequest } from "next/server";

// Optimistic check only: real checks happen in requireSession().
export function proxy(req: NextRequest) {
  if (!req.cookies.get("r1_session")) return NextResponse.redirect(new URL("/login", req.url));
  return NextResponse.next();
}
export const config = {
  matcher: ["/((?!login|demo|_next/static|_next/image|favicon.ico|manifest.webmanifest|r1-carwash-icon-192.png|r1-carwash-icon-512.png|r1-logo-cropped.png|r1-apple-icon-180.png).*)"],
};
