import type { ReactNode } from "react";
import { PageLayout } from "@/components/PageLayout";
import { SessionBoundary } from "@/components/Session";

// Compatibility wrapper for tournament pages using the shared protected session.
export default function ProtectedPage({
  role,
  children,
}: {
  role: "admin" | "scorekeeper";
  children: ReactNode;
}) {
  return (
    <SessionBoundary requiredRole={role}>
      <PageLayout>{children}</PageLayout>
    </SessionBoundary>
  );
}
