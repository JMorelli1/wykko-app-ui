import { Alert } from "@/components/ui/alert";
import Link from "next/link";
import { Suspense } from "react";
import { AssignedEventsWorkspace } from "./_components/AssignedEventsList";
import { AssignedWorkspace } from "@/components/Workspace/AssignedWorkspace";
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
    return <AssignedWorkspace />;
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

  return <AssignedEventsWorkspace tournamentId={parsedTournamentId} />;
}
