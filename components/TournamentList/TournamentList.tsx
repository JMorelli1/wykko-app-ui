"use client";

import { useEffect, useState } from "react";
import { PageContentHeader } from "@/components/PageContentHeader";
import { useSession } from "@/components/Session";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { LinkButton } from "@/components/ui/link-button";
import { createTournamentClient } from "@/lib/tournaments/client";
import { formatStart } from "@/lib/tournaments/datetime";
import {
  redirectIfSignedOut,
  tournamentNotice,
} from "@/lib/tournaments/errors";
import { canManageTournaments } from "@/lib/tournaments/permissions";
import { isTournamentClosed, type Tournament } from "@/lib/tournaments/types";
import { useBrowserTimeZone } from "@/lib/tournaments/use-browser-time-zone";
import styles from "./TournamentList.module.css";

type ListState =
  | { status: "loading" }
  | { status: "error"; error: unknown }
  | { status: "ready"; tournaments: Tournament[] };

/** Every saved tournament, whoever created it, with a way to open one and (for administrators) to create one. */
const TournamentList = () => {
  const { account } = useSession();
  const role = account?.accountRole;
  // Keep one client so its in-memory CSRF token survives re-renders.
  const [client] = useState(createTournamentClient);
  const [state, setState] = useState<ListState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const browserZone = useBrowserTimeZone();
  const canCreate = canManageTournaments(account);

  useEffect(() => {
    let active = true;
    client.list().then(
      (tournaments) => {
        if (active) setState({ status: "ready", tournaments });
      },
      (error: unknown) => {
        if (!active || redirectIfSignedOut(error)) return;
        setState({ status: "error", error });
      },
    );
    return () => {
      active = false;
    };
  }, [client, attempt]);

  const retry = () => {
    setState({ status: "loading" });
    setAttempt((count) => count + 1);
  };

  const isEmpty = state.status === "ready" && state.tournaments.length === 0;
  const createAction = canCreate && (
    <LinkButton href="/admin/tournaments/new">Create tournament</LinkButton>
  );

  return (
    <section className={styles.section} aria-labelledby="tournaments-heading">
      {role && (
        <LinkButton
          href={`/${role}`}
          variant="link"
          size="sm"
          className={styles.back}
        >
          ← Home
        </LinkButton>
      )}
      <PageContentHeader
        title="Tournaments"
        titleId="tournaments-heading"
        extraActions={!isEmpty && createAction}
      />

      {state.status === "loading" && (
        <Alert tone="loading" message="Loading tournaments…" />
      )}

      {state.status === "error" && (
        <Alert
          {...tournamentNotice(state.error, "list")}
          action={
            <Button variant="outline" onClick={retry}>
              Try again
            </Button>
          }
        />
      )}

      {isEmpty && (
        <Alert
          tone="empty"
          message={
            <>
              <p>No tournaments have been created yet.</p>
              {!canCreate && <p>An administrator can create the first one.</p>}
            </>
          }
          action={createAction}
        />
      )}

      {state.status === "ready" && state.tournaments.length > 0 && (
        <ul className={styles.list}>
          {state.tournaments.map((tournament) => (
            <li key={tournament.tournamentId} className={styles.item}>
              <div className={styles.summary}>
                <h2 className={styles.name}>{tournament.name}</h2>
                <p className={styles.meta}>
                  <time dateTime={tournament.startTimestamp}>
                    {formatStart(tournament.startTimestamp, browserZone)}
                  </time>
                  {isTournamentClosed(tournament) && (
                    <>
                      {" "}
                      <Badge variant="inactive">Closed</Badge>
                    </>
                  )}
                </p>
              </div>
              {role && (
                <LinkButton
                  variant="outline"
                  href={
                    role === "scorekeeper"
                      ? `/myevents?tournamentId=${tournament.tournamentId}`
                      : `/${role}/tournaments/${tournament.tournamentId}`
                  }
                  aria-label={`Open ${tournament.name}`}
                >
                  Open
                </LinkButton>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};

export default TournamentList;
