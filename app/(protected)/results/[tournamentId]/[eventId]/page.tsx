import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PublishedResults } from "@/components/EventResults/EventResults";
import { StatusMessage } from "@/components/ui/status-message";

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
        fallback={<StatusMessage>Loading published results…</StatusMessage>}
      >
        <Presentation params={params} />
      </Suspense>
    </main>
  );
}
