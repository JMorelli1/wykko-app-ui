"use client";

import { useSession } from "@/components/Session";
import { TournamentScope } from "@/components/TournamentScope/TournamentScope";
import AdminOverviewPage from "@/components/Workspace/AdminOverviewPage";
import ScorekeeperOverviewPage from "@/components/Workspace/ScorekeeperOverviewPage";

export default function WorkspaceOverview() {
  const { account } = useSession();

  return account.accountRole === "admin" ? (
    <TournamentScope empty={<AdminOverviewPage />}>
      <AdminOverviewPage />
    </TournamentScope>
  ) : (
    <ScorekeeperOverviewPage />
  );
}
