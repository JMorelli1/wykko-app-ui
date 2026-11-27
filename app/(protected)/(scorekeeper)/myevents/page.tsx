import { Suspense } from "react";
import { AssignedEventsList } from "./_components/AssignedEventsList";
import TournamentList from "@/components/TournamentList";
export const metadata = { title: "My Events | RingReady" };

type MyEventsPageProps = {
  searchParams: Promise<{
    tournamentId?: string | string[];
  }>;
};

export default function MyEventsPage({ searchParams }: MyEventsPageProps) {
  return (
    <Suspense fallback={<div>Loading assigned events...</div>}>
      <MyEventsContent searchParams={searchParams} />
    </Suspense>
  );
}

async function MyEventsContent({ searchParams }: MyEventsPageProps) {
  const { tournamentId } = await searchParams;

  if (typeof tournamentId !== "string" || !tournamentId) {
  return <TournamentList />;
}
  const parsedTournamentId = Number(tournamentId);

  if (
    !Number.isSafeInteger(parsedTournamentId) ||
    parsedTournamentId <= 0
  ) {
    return <div>Invalid tournament.</div>;
  }

  return <AssignedEventsList tournamentId={parsedTournamentId} />;
}