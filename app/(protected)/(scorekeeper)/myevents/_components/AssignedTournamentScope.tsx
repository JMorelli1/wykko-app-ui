"use client";

import { useSession } from "@/components/Session";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { LinkButton } from "@/components/ui/link-button";
import { assignedTournamentsOptions } from "@/lib/tournaments/assigned";
import { formatStart } from "@/lib/tournaments/datetime";
import { defaultTournament } from "@/lib/tournaments/default";
import { useBrowserTimeZone } from "@/lib/tournaments/use-browser-time-zone";
import { useTournamentId } from "@/lib/tournaments/useTournamentId";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import styles from "./AssignedTournamentScope.module.css";

/** Lists every assignment instead of opening the default tournament. */
const chooseHref = "/myevents?choose=tournament";

const invalidLink = (
  <Alert
    title="Invalid tournament link."
    action={<Link href={chooseHref}>Choose a tournament</Link>}
  />
);

/**
 * Resolve the assigned tournament from `?tournamentId` and render children for it.
 * Without an id, open the active assignment, or the latest one if none is active;
 * `?choose=tournament` lists the assignments instead. With `requireTournamentId`
 * a missing id is an invalid link.
 */
export function AssignedTournamentScope({
  requireTournamentId = false,
  children,
}: {
  requireTournamentId?: boolean;
  children: (id: number, scope: { closed: boolean }) => ReactNode;
}) {
  const identity = useTournamentId();
  if (
    identity.status === "invalid" ||
    (identity.status === "missing" && requireTournamentId)
  )
    return invalidLink;
  return (
    <AssignedTournament
      id={identity.status === "valid" ? identity.id : undefined}
    >
      {children}
    </AssignedTournament>
  );
}

function AssignedTournament({
  id,
  children,
}: {
  id?: number;
  children: (id: number, scope: { closed: boolean }) => ReactNode;
}) {
  const { account } = useSession();
  const router = useRouter();
  const zone = useBrowserTimeZone();
  const assignments = useQuery(assignedTournamentsOptions(account.id));
  const tournaments = assignments.data;
  const choosing = useSearchParams().get("choose") === "tournament";
  const opening =
    id || choosing || !tournaments ? undefined : defaultTournament(tournaments);
  const openingId = opening?.tournamentId;
  useEffect(() => {
    if (openingId) router.replace(`/myevents?tournamentId=${openingId}`);
  }, [openingId, router]);
  const tournament = tournaments?.find((t) => t.tournamentId === id);

  if (assignments.isError)
    return (
      <Alert
        title="Unable to load assignments."
        action={
          <Button onClick={() => void assignments.refetch()}>Try again</Button>
        }
      />
    );
  if (!tournaments)
    return <Alert tone="loading" message="Loading assignments…" />;
  if (tournament)
    return (
      <>
        {tournaments.length > 1 && (
          <LinkButton variant="link" href={chooseHref}>
            Switch tournament
          </LinkButton>
        )}
        {children(tournament.tournamentId, {
          closed: tournament.status === "CLOSED",
        })}
      </>
    );
  if (id)
    return (
      <Alert
        title="Tournament assignment unavailable."
        action={<LinkButton href="/myevents">My Events</LinkButton>}
      />
    );
  if (!tournaments.length)
    return (
      <Alert
        tone="empty"
        message="No events are assigned to you yet."
        action={
          <Button onClick={() => void assignments.refetch()}>Refresh</Button>
        }
      />
    );
  if (opening)
    return <Alert tone="loading" message="Opening assigned tournament…" />;
  return (
    <section className={styles.tournaments}>
      <h1>My tournaments</h1>
      {tournaments.map((t) => (
        <div key={t.tournamentId}>
          <LinkButton
            variant="link"
            href={`/myevents?tournamentId=${t.tournamentId}`}
          >
            {t.name} · {formatStart(t.startTimestamp, zone)}
          </LinkButton>
        </div>
      ))}
    </section>
  );
}
