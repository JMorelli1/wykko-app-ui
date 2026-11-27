import { Suspense } from "react";
import { AssignedEventDetails } from "../_components/AssignedEventDetails";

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
    <Suspense fallback={<div>Loading event...</div>}>
      <AssignedEventContent
        params={params}
        searchParams={searchParams}
      />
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
    return <div>Missing tournament.</div>;
  }

  const parsedTournamentId = Number(tournamentId);

  if (
    !Number.isSafeInteger(parsedTournamentId) ||
    parsedTournamentId <= 0
  ) {
    return <div>Invalid tournament.</div>;
  }

  return (
    <AssignedEventDetails
      tournamentId={parsedTournamentId}
      routeId={eventId}
    />
  );
}