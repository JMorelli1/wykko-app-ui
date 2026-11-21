import { Suspense } from "react";
import EventWorkspace from "@/components/Events/EventWorkspace";
import { StatusMessage } from "@/components/ui/status-message";

export const metadata = { title: "Tournament Events | RingReady" };

type Props = { params: Promise<{ tournamentId: string }> };

async function TournamentEventContent({ params }: Props) {
  const { tournamentId } = await params;
  return <EventWorkspace tournamentId={tournamentId} />;
}

export default function TournamentEventsPage({ params }: Props) {
  return (
    <Suspense fallback={<StatusMessage>Loading events…</StatusMessage>}>
      <TournamentEventContent params={params} />
    </Suspense>
  );
}
