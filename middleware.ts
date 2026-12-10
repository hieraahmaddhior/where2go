import { NextResponse, type NextRequest } from "next/server";
import { verifyAccessJwt } from "@/lib/access";

// Admin pages and APIs require a valid Cloudflare Access login. Only `next dev` skips the check.
export async function middleware(request: NextRequest) {
  // Writes must come from this site's own pages, not a form or script on another origin.
  const origin = request.headers.get("origin");
  if (request.method !== "GET" && request.method !== "HEAD" && origin && new URL(origin).host !== request.nextUrl.host) {
    return new NextResponse("Forbidden", { status: 403 });
  }
  if (process.env.NODE_ENV === "development") return NextResponse.next();
  const ok = await verifyAccessJwt(
    request.headers.get("cf-access-jwt-assertion"),
    process.env.ACCESS_TEAM_DOMAIN ?? "",
    process.env.ACCESS_AUD ?? "",
  );
  return ok ? NextResponse.next() : new NextResponse("Forbidden", { status: 403 });
}

export const config = { matcher: ["/admin/:path*", "/api/admin/:path*"] };
