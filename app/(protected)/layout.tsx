import {
    SessionLoading,
    SessionProvider,
    SessionRecovery,
} from "@/components/Session";
import { readProtectedSession } from "@/lib/auth/server";
import { redirect } from "next/navigation";
import { ReactNode, Suspense } from "react";

const ProtectedContent = async ({ children }: { children: ReactNode }) => {
  const session = await readProtectedSession();

  if (session.status !== "authenticated") {
    if (session.status === "anonymous") {
      redirect("/login");
    }
    return <SessionRecovery reason={session.status} />;
  }

  return (
    <SessionProvider initialAccount={session.account}>
      {children}
    </SessionProvider>
  );
};

export default function ProtectedLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<SessionLoading />}>
      <ProtectedContent>{children}</ProtectedContent>
    </Suspense>
  );
}
