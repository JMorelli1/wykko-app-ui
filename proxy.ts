import { readSession } from "@/lib/auth/server";
import { landingPath } from "@/lib/auth/types";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

export async function proxy(request: NextRequest) {
  const session = await readSession();

  // If the user visits the root URL, route them to the appropriate entry page.
  if (session.status !== "authenticated") {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  return NextResponse.redirect(new URL(landingPath(), request.url));
}

export const config = {
  matcher: ["/"], // Only run on the root route
};
