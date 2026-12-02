"use client";
import styles from "./AssignedWorkspace.module.css";
import { useSession } from "@/components/Session";
import { useQuery } from "@tanstack/react-query";
import { assignedTournamentsOptions } from "@/lib/tournaments/assigned";
import { formatStart } from "@/lib/tournaments/datetime";
import { useBrowserTimeZone } from "@/lib/tournaments/use-browser-time-zone";
import { useEffect, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { LinkButton } from "@/components/ui/link-button";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";

export function AssignedWorkspace({
  id,
  children,
}: {
  id?: number;
  children?: (closed: boolean) => ReactNode;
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
  return (
    <>
      {assignments.isError ? (
        <Alert
          title="Unable to load assignments."
          action={
            <Button onClick={() => void assignments.refetch()}>
              Try again
            </Button>
          }
        />
      ) : !tournaments ? (
        <Alert tone="loading" message="Loading assignments…" />
      ) : tournament ? (
        <>
          {tournaments.length > 1 && (
            <LinkButton variant="link" href="/myevents">
              Switch tournament
            </LinkButton>
          )}
          {children?.(tournament.status === "CLOSED")}
        </>
      ) : id ? (
        <Alert
          title="Tournament assignment unavailable."
          action={<LinkButton href="/myevents">My Events</LinkButton>}
        />
      ) : !tournaments.length ? (
        <Alert
          tone="empty"
          message="No events are assigned to you yet."
          action={
            <Button onClick={() => void assignments.refetch()}>Refresh</Button>
          }
        />
      ) : tournaments.length === 1 ? (
        <Alert tone="loading" message="Opening assigned tournament…" />
      ) : (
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
      )}
    </>
  );
}
