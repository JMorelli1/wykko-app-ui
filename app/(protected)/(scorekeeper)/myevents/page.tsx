import { Suspense } from "react";
import TournamentDetails from "@/components/TournamentDetails";
import TournamentList from "@/components/TournamentList";

export const metadata = { title: "My Events | RingReady" };

type MyEventsPageProps = {
  searchParams: Promise<{
    tournamentId?: string | string[];
    created?: string | string[];
  }>;
};

export default function MyEventsPage({ searchParams }: MyEventsPageProps) {
  return (
    <Suspense fallback={<div>Loading tournaments...</div>}>
      <MyEventsContent searchParams={searchParams} />
    </Suspense>
  );
}

async function MyEventsContent({ searchParams }: MyEventsPageProps) {
  const { tournamentId, created } = await searchParams;

  if (typeof tournamentId !== "string" || !tournamentId) {
    return <TournamentList />;
  }

  return (
    <TournamentDetails
      key={tournamentId}
      id={tournamentId}
      justCreated={created === "1"}
    />
  );
}
