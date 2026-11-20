"use client";

import { useSession } from "@/components/Session";
import AdminOverviewPage from "@/components/Workspace/AdminOverviewPage";
import ScorekeeperOverviewPage from "@/components/Workspace/ScorekeeperOverviewPage";

export default function WorkspaceOverview() {
  const { account } = useSession();

  return account.accountRole === "admin" ? (
    <AdminOverviewPage />
  ) : (
    <ScorekeeperOverviewPage />
  );
}
