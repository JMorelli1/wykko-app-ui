import { SessionLoading, SessionRecovery } from "@/components/Session";
import { readSession } from "@/lib/auth/server";
import { landingPath } from "@/lib/auth/types";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { LoginForm } from "./_components/LoginForm";

/** Redirect existing sessions or pass the request's sign-in status to the form. */
const LoginContent = async ({ searchParams }: PageProps<"/login">) => {
  const session = await readSession();
  if (session.status === "authenticated")
    redirect(landingPath(session.account.accountRole));
  if (session.status === "unavailable" || session.status === "forbidden") {
    return <SessionRecovery reason={session.status} />;
  }
  const params = await searchParams;
  return (
    <LoginForm
      reason={typeof params.reason === "string" ? params.reason : undefined}
    />
  );
};

const LoginPage = (props: PageProps<"/login">) => {
  return (
    <Suspense fallback={<SessionLoading />}>
      <LoginContent {...props} />
    </Suspense>
  );
};

export default LoginPage;
