"use client";

import Link from "next/link";
import EventWorkspace from "@/components/Events/EventWorkspace";
import { PageContentHeader } from "@/components/PageContentHeader";
import { useSession } from "@/components/Session";
import { TournamentScope } from "@/components/TournamentScope/TournamentScope";
import { Alert } from "@/components/ui/alert";
import { canManageTournaments } from "@/lib/tournaments/permissions";

export function ScopedEventWorkspace() {
  const { account } = useSession();
  const fallbackHeader = <PageContentHeader title="Tournament events" />;

  if (account?.accountRole !== "admin" || !canManageTournaments(account)) {
    return (
      <>
        {fallbackHeader}
        <Alert
          title="Access denied"
          message="Administrator access is required to manage events."
        />
      </>
    );
  }

  return (
    <TournamentScope
      fallbackHeader={fallbackHeader}
      empty={
        <p>
          No tournaments yet. <Link href="/overview">Create a tournament</Link>{" "}
          before adding events.
        </p>
      }
    >
      {(id) => <EventWorkspace tournamentId={id} />}
    </TournamentScope>
  );
}
