import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PublishedResults } from "@/components/EventResults/EventResults";
import { Alert } from "@/components/ui/alert";

export const metadata = { title: "Published results | RingReady" };

type ResultsParams = PageProps<"/results/[tournamentId]/[eventId]">["params"];

async function Presentation({ params }: { params: ResultsParams }) {
  const { tournamentId, eventId } = await params;
  const ids = [tournamentId, eventId];
  if (
    !ids.every(
      (id) => /^[1-9]\d*$/.test(id) && Number.isSafeInteger(Number(id)),
    )
  ) {
    notFound();
  }

  return (
    <PublishedResults
      tournamentId={Number(tournamentId)}
      eventId={Number(eventId)}
      presentation
    />
  );
}

export default function ResultsPage({ params }: { params: ResultsParams }) {
  return (
    <main>
      <Suspense
        fallback={<Alert tone="loading" message="Loading published results…" />}
      >
        <Presentation params={params} />
      </Suspense>
    </main>
  );
}
