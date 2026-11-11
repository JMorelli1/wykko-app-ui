import { landingPath } from "@/lib/auth/types";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

export function proxy(request: NextRequest) {
  // The protected landing page handles authentication and session recovery.
  return NextResponse.redirect(new URL(landingPath(), request.url));
}

export const config = {
  matcher: ["/"], // Only run on the root route
};
