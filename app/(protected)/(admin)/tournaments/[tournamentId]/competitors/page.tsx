import { Suspense } from "react";
import CompetitorWorkspace from "@/components/Competitors/CompetitorWorkspace";

type Props = { params: Promise<{ tournamentId: string }> };

export const metadata = { title: "Tournament Competitors | RingReady" };

async function TournamentCompetitorContent({ params }: Props) {
  const { tournamentId } = await params;
  return <CompetitorWorkspace initialTournamentId={Number(tournamentId)} />;
}

export default function CompetitorsPage({ params }: Props) {
  return (
    <Suspense fallback={<p role="status">Loading competitors…</p>}>
      <TournamentCompetitorContent params={params} />
    </Suspense>
  );
}
