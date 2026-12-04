import { readProtectedSession } from "@/lib/auth/server";
import { landingPath } from "@/lib/auth/types";
import { redirect } from "next/navigation";

/** Send signed-in users from "/" to their role's landing page. */
export default async function RootPage() {
  const session = await readProtectedSession();
  // The protected layout renders recovery UI for non-authenticated sessions.
  if (session.status !== "authenticated") return null;
  redirect(landingPath(session.account.accountRole));
}
