import { Alert } from "@/components/ui/alert";
import Link from "next/link";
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
    <Suspense
      fallback={<Alert tone="loading" message="Loading assigned events…" />}
    >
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

  if (!Number.isSafeInteger(parsedTournamentId) || parsedTournamentId <= 0) {
    return (
      <Alert
        title="Invalid tournament link."
        action={<Link href="/myevents">Choose a tournament</Link>}
      />
    );
  }

  return <AssignedEventsList tournamentId={parsedTournamentId} />;
}
