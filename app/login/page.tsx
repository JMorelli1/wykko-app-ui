import { Suspense } from "react";
import { redirect } from "next/navigation";
import { readSession } from "@/lib/auth/server";
import { landingPath } from "@/lib/auth/types";
import { SessionLoading } from "@/components/auth/session-feedback";
import LoginForm from "@/components/LoginForm";

export const metadata = { title: "Sign in | RingReady" };

/** Redirect existing sessions or pass the request's sign-in status to the form. */
const LoginContent = async ({ searchParams }: PageProps<"/login">) => {
  const session = await readSession();
  if (session.status === "authenticated")
    redirect(landingPath(session.account.accountRole));
  const params = await searchParams;
  return (
    <LoginForm
      reason={typeof params.reason === "string" ? params.reason : undefined}
      unavailable={session.status === "unavailable"}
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
