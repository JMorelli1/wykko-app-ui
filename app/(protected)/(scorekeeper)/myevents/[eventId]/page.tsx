import { Alert } from "@/components/ui/alert";
import Link from "next/link";
import { Suspense } from "react";
import { AssignedEventWorkspace } from "../_components/AssignedEventDetails";

export const metadata = { title: "Event | RingReady" };

type AssignedEventPageProps = {
  params: Promise<{
    eventId: string;
  }>;
  searchParams: Promise<{
    tournamentId?: string | string[];
  }>;
};

export default function AssignedEventPage({
  params,
  searchParams,
}: AssignedEventPageProps) {
  return (
    <Suspense fallback={<Alert tone="loading" message="Loading event…" />}>
      <AssignedEventContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function AssignedEventContent({
  params,
  searchParams,
}: AssignedEventPageProps) {
  const { eventId } = await params;
  const { tournamentId } = await searchParams;

  if (typeof tournamentId !== "string" || !tournamentId) {
    return (
      <Alert
        title="Invalid tournament link."
        action={<Link href="/myevents">Choose a tournament</Link>}
      />
    );
  }

  const parsedTournamentId = Number(tournamentId);

  if (!Number.isSafeInteger(parsedTournamentId) || parsedTournamentId <= 0) {
    return (
      <Alert
        title="Invalid tournament link."
        action={<Link href="/myevents">Choose a tournament</Link>}
      />
    );
  }

  return (
    <AssignedEventWorkspace
      tournamentId={parsedTournamentId}
      routeId={eventId}
    />
  );
}
