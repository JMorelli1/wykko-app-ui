"use client";

import { Alert } from "@/components/ui/alert";
import {
  QueryBoundary,
  requestMessage,
} from "@/components/Query/QueryBoundary";
import { useSession } from "@/components/Session";
import { TournamentScope } from "@/components/TournamentScope/TournamentScope";
import { CompetitorsHeader } from "./_components/CompetitorsHeader";
import { CompetitorsPage } from "./_components/CompetitorsPage";

export default function CompetitorsRoute() {
  const { account, status } = useSession();
  const fallbackHeader = <CompetitorsHeader />;

  return (
    <>
      {status === "ready" && account.accountRole === "admin" ? (
        <TournamentScope fallbackHeader={fallbackHeader}>
          {(id) => (
            <QueryBoundary
              loading="Loading registered competitors…"
              fallbackHeader={fallbackHeader}
              formatError={requestMessage}
            >
              <CompetitorsPage tournamentId={id} />
            </QueryBoundary>
          )}
        </TournamentScope>
      ) : (
        <>
          {fallbackHeader}
          <Alert message="Only signed-in administrators can manage competitor registrations." />
        </>
      )}
    </>
  );
}
