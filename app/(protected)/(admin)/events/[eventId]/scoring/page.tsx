import { Alert } from "@/components/ui/alert";
import { Suspense } from "react";
import { EventScoringWorkspace } from "../_components/EventScoringWorkspace";

export const metadata = { title: "Event Scoring | RingReady" };

async function EventScoringContent({
  params,
}: Pick<PageProps<"/events/[eventId]/scoring">, "params">) {
  const { eventId } = await params;
  return <EventScoringWorkspace eventId={eventId} />;
}

export default function EventScoringPage({
  params,
}: PageProps<"/events/[eventId]/scoring">) {
  return (
    <Suspense fallback={<Alert tone="loading" message="Loading event…" />}>
      <EventScoringContent params={params} />
    </Suspense>
  );
}
