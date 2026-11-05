import { readSession } from "@/lib/auth/server";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import AdminLayout from "../(admin)/_components/AdminLayout";
import AdminOverviewPage from "../(admin)/_components/AdminOverviewPage";
import ScorekeeperLayout from "../(scorekeeper)/_components/ScorekeeperLayout";
import ScorekeeperOverviewPage from "../(scorekeeper)/_components/ScorekeeperOverviewPage";

async function OverviewWrapper() {
  const session = await readSession();

  if (session.status !== "authenticated") redirect("/");

  if (session.account.accountRole === "admin") {
    return (
      <AdminLayout>
        <AdminOverviewPage />
      </AdminLayout>
    );
  }

  if (session.account.accountRole === "scorekeeper") {
    return (
      <ScorekeeperLayout>
        <ScorekeeperOverviewPage />
      </ScorekeeperLayout>
    );
  }
}

export default function OverviewPage() {
  return (
    <Suspense fallback={<p>Loading overview.....</p>}>
      <OverviewWrapper />
    </Suspense>
  );
}
