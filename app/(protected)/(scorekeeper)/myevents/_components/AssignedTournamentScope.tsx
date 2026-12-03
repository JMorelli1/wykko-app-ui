"use client";

import { useSession } from "@/components/Session";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { LinkButton } from "@/components/ui/link-button";
import { assignedTournamentsOptions } from "@/lib/tournaments/assigned";
import { formatStart } from "@/lib/tournaments/datetime";
import { useBrowserTimeZone } from "@/lib/tournaments/use-browser-time-zone";
import { useTournamentId } from "@/lib/tournaments/useTournamentId";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import styles from "./AssignedTournamentScope.module.css";

const invalidLink = (
  <Alert
    title="Invalid tournament link."
    action={<Link href="/myevents">Choose a tournament</Link>}
  />
);

/**
 * Resolve the assigned tournament from `?tournamentId` and render children for it.
 * Without an id, open the only assignment or list the assignments to choose from,
 * unless `requireTournamentId` is set, in which case the link is invalid.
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
  useEffect(() => {
    if (!id && tournaments?.length === 1)
      router.replace(`/myevents?tournamentId=${tournaments[0].tournamentId}`);
  }, [id, tournaments, router]);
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
          <LinkButton variant="link" href="/myevents">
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
  if (tournaments.length === 1)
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
