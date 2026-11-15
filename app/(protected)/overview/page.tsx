import { SessionLoading, SessionRecovery } from "@/components/Session";
import { readSession } from "@/lib/auth/server";
import { landingPath } from "@/lib/auth/types";
import { redirect } from "next/navigation";
import { Suspense } from "react";

async function OverviewRedirect() {
  const session = await readSession();
  if (session.status === "anonymous") redirect("/login");
  if (session.status !== "authenticated") {
    return <SessionRecovery forbidden={session.status === "forbidden"} />;
  }
  redirect(landingPath(session.account.accountRole));
}

export default function OverviewPage() {
  return (
    <Suspense fallback={<SessionLoading />}>
      <OverviewRedirect />
    </Suspense>
  );
}
