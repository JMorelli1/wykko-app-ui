import { SessionLoading, SessionRecovery } from "@/components/Session";
import ProtectedPage from "@/components/ProtectedPage";
import { readSession } from "@/lib/auth/server";
import { landingPath } from "@/lib/auth/types";
import { redirect } from "next/navigation";
import { Suspense } from "react";

async function SessionRedirect() {
  const session = await readSession();
  if (session.status === "authenticated")
    redirect(landingPath(session.account.accountRole));
  if (session.status === "anonymous") redirect("/login");
  return <SessionRecovery forbidden={session.status === "forbidden"} />;
}

export default function Home() {
  return (
    <ProtectedPage isProtected={false} >
      <Suspense fallback={<SessionLoading />}>
        <SessionRedirect />
      </Suspense>
    </ProtectedPage>
  );
}
