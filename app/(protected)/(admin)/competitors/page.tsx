"use client";

import { QueryBoundary } from "@/components/Query/QueryBoundary";
import { useSession } from "@/components/Session";
import { TournamentScope } from "@/components/TournamentScope/TournamentScope";
import { CompetitorsHeader } from "./_components/CompetitorsHeader";
import { CompetitorsPage } from "./_components/CompetitorsPage";
import styles from "./page.module.css";

export default function CompetitorsRoute() {
  const { account, status } = useSession();
  const fallbackHeader = <CompetitorsHeader />;

  return (
    <section className={styles.page}>
      {status === "ready" && account.accountRole === "admin" ? (
        <TournamentScope fallbackHeader={fallbackHeader}>
          {(id) => (
            <QueryBoundary
              loading="Loading registered competitors…"
              fallbackHeader={fallbackHeader}
            >
              <CompetitorsPage tournamentId={id} />
            </QueryBoundary>
          )}
        </TournamentScope>
      ) : (
        <>
          {fallbackHeader}
          <p role="alert">
            Only signed-in administrators can manage competitor registrations.
          </p>
        </>
      )}
    </section>
  );
}
