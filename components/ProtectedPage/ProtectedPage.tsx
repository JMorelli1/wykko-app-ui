import { readSession } from "@/lib/auth/server";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import {
  AccessDenied,
  SessionBoundary,
  SessionLoading,
  SessionProvider,
  SessionRecovery,
} from "@/components/Session";
import styles from "./ProtectedPage.module.css";
import type { ProtectedPageProps } from "./ProtectedPage.types";

/** Verify the session on the server before rendering protected content. */
const ProtectedContent = async ({ role, children }: ProtectedPageProps) => {
  if (typeof role !== "string") {
    throw new TypeError("Value must be a string");
  }

  const session = await readSession();

  if (session.status === "anonymous") redirect("/login");
  if (session.status !== "authenticated") {
    return <SessionRecovery forbidden={session.status === "forbidden"} />;
  }

  // This protects the rendered page; data fetches must enforce their own authorization.
  const authorized = session.account.accountRole === role;
  return (
    <SessionProvider initialAccount={session.account}>
      <SessionBoundary requiredRole={role}>
        {authorized ? children : <AccessDenied requiredRole={role} />}
      </SessionBoundary>
    </SessionProvider>
  );
};

const PageFrame = (props: ProtectedPageProps) => {
  const { children, isProtected = true } = props;

  return (
    <main className={styles.page}>
      <div className={styles.content}>
        <Suspense fallback={<SessionLoading />}>
          {isProtected ? <ProtectedContent {...props} /> : children}
        </Suspense>
      </div>
    </main>
  );
};

export default PageFrame;
