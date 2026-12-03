import { Alert } from "@/components/ui/alert";
import Link from "next/link";
import { Suspense } from "react";
import { AssignedEventResultsWorkspace } from "../../_components/AssignedEventResults";

export const metadata = { title: "Results | RingReady" };

type AssignedEventResultsPageProps = {
  params: Promise<{
    eventId: string;
  }>;
  searchParams: Promise<{
    tournamentId?: string | string[];
  }>;
};

export default function AssignedEventResultsPage({
  params,
  searchParams,
}: AssignedEventResultsPageProps) {
  return (
    <Suspense fallback={<Alert tone="loading" message="Loading results…" />}>
      <AssignedEventResultsContent
        params={params}
        searchParams={searchParams}
      />
    </Suspense>
  );
}

async function AssignedEventResultsContent({
  params,
  searchParams,
}: AssignedEventResultsPageProps) {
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
    <AssignedEventResultsWorkspace
      tournamentId={parsedTournamentId}
      routeId={eventId}
    />
  );
}
