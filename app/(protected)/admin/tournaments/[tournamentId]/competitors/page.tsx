import { Suspense } from "react";
import ProtectedPage from "@/components/ProtectedPage";
import CompetitorRoster from "@/components/Competitors/CompetitorRoster";

type Props = { params: Promise<{ tournamentId: string }> };

export const metadata = { title: "Competitors | RingReady" };

async function RosterContent({ params }: Props) {
  const { tournamentId } = await params;
  return <CompetitorRoster tournamentId={tournamentId} />;
}

/** Keep the shared login/role boundary; never reproduce authentication here. */
export default function CompetitorsPage({ params }: Props) {
  return (
    <ProtectedPage role="admin">
      <Suspense fallback={<p role="status">Loading tournament…</p>}>
        <RosterContent params={params} />
      </Suspense>
    </ProtectedPage>
  );
}
