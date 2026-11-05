import {
  SessionLoading,
  SessionProvider,
  SessionRecovery,
} from "@/components/Session";
import { readSession } from "@/lib/auth/server";
import { redirect } from "next/navigation";
import { ReactNode, Suspense } from "react";

const ProtectedContent = async ({ children }: { children: ReactNode }) => {
  const session = await readSession();

  if (session.status === "anonymous") redirect("/login");
  if (session.status !== "authenticated") {
    return <SessionRecovery forbidden={session.status === "forbidden"} />;
  }

  return (
    <SessionProvider initialAccount={session.account}>
      {children}
    </SessionProvider>
  );
};

const PageFrame = ({ children }: { children: ReactNode }) => {
  return (
    <Suspense fallback={<SessionLoading />}>
      <ProtectedContent>{children}</ProtectedContent>
    </Suspense>
  );
};

export default PageFrame;
