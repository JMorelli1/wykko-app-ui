"use client";

import { useEffect, useState } from "react";
import { PageContentHeader } from "@/components/PageContentHeader";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { LinkButton } from "@/components/ui/link-button";
import { StatusMessage } from "@/components/ui/status-message";
import { createTournamentClient } from "@/lib/tournaments/client";
import { useSession } from "@/components/Session";
import { formatStart } from "@/lib/tournaments/datetime";
import {
  isNotFound,
  redirectIfSignedOut,
  tournamentNotice,
} from "@/lib/tournaments/errors";
import { canManageTournaments } from "@/lib/tournaments/permissions";
import { isTournamentClosed, type Tournament } from "@/lib/tournaments/types";
import { useBrowserTimeZone } from "@/lib/tournaments/use-browser-time-zone";
import type { TournamentDetailsProps } from "./TournamentDetails.types";
import styles from "./TournamentDetails.module.css";

type DetailsState =
  | { status: "loading" }
  | { status: "error"; error: unknown }
  | { status: "ready"; tournament: Tournament };

/** Read-only details, always retrieved from the API so they show what was actually saved. */
const TournamentDetails = ({
  id,
  justCreated = false,
}: TournamentDetailsProps) => {
  const { account } = useSession();
  const role = account?.accountRole;
  const listHref = role === "scorekeeper" ? "/myevents" : "/admin/tournaments";
  const [client] = useState(createTournamentClient);
  const [state, setState] = useState<DetailsState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const browserZone = useBrowserTimeZone();

  useEffect(() => {
    let active = true;
    client.get(id).then(
      (tournament) => {
        if (active) setState({ status: "ready", tournament });
      },
      (error: unknown) => {
        if (!active || redirectIfSignedOut(error)) return;
        setState({ status: "error", error });
      },
    );
    return () => {
      active = false;
    };
  }, [client, id, attempt]);

  const retry = () => {
    setState({ status: "loading" });
    setAttempt((count) => count + 1);
  };

  const closed =
    state.status === "ready" && isTournamentClosed(state.tournament);

  return (
    <section className={styles.section} aria-labelledby="tournament-heading">
      {role && (
        <LinkButton
          href={listHref}
          variant="link"
          size="sm"
          className={styles.back}
        >
          ← All tournaments
        </LinkButton>
      )}
      <PageContentHeader
        title={state.status === "ready" ? state.tournament.name : "Tournament"}
        titleId="tournament-heading"
        extraActions={
          closed ? <Badge variant="inactive">Closed</Badge> : undefined
        }
      />

      {state.status === "loading" && (
        <StatusMessage>Loading tournament…</StatusMessage>
      )}

      {state.status === "error" && (
        <div className={styles.stack}>
          <Alert {...tournamentNotice(state.error, "open")} />
          {isNotFound(state.error) ? (
            <LinkButton href={listHref} variant="outline">
              Back to tournaments
            </LinkButton>
          ) : (
            <Button variant="outline" onClick={retry}>
              Try again
            </Button>
          )}
        </div>
      )}

      {state.status === "ready" && (
        <div className={styles.details}>
          {justCreated && (
            <Alert
              tone="success"
              title="Tournament created."
              message="It’s saved and now appears in your tournament list."
            />
          )}
          <dl className={styles.fields}>
            <div className={styles.field}>
              <dt>Name</dt>
              <dd>{state.tournament.name}</dd>
            </div>
            <div className={styles.field}>
              <dt>Venue</dt>
              <dd>{state.tournament.venue}</dd>
            </div>
            <div className={styles.field}>
              <dt>Starts</dt>
              <dd>
                <time dateTime={state.tournament.startTimestamp}>
                  {formatStart(state.tournament.startTimestamp, browserZone)}
                </time>
                {browserZone && (
                  <span className={styles.zone}>
                    Shown in your time zone ({browserZone})
                  </span>
                )}
              </dd>
            </div>
          </dl>
          {role === "admin" && account && canManageTournaments(account) && (
            <LinkButton
              href={`/events?tournamentId=${state.tournament.tournamentId}`}
            >
              {closed ? "View events" : "Manage events"}
            </LinkButton>
          )}
        </div>
      )}
    </section>
  );
};

export default TournamentDetails;
