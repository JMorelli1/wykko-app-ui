import { Alert } from "@/components/ui/alert";
import { Suspense } from "react";
import { EventWorkspace } from "./_components/EventWorkspace";

export const metadata = { title: "Event Details | RingReady" };

async function EventDetailsContent({
  params,
}: {
  params: Promise<{ eventId: string }>;
}) {
  const { eventId } = await params;
  return <EventWorkspace eventId={eventId} />;
}

export default function EventDetailsPage({
  params,
}: PageProps<"/events/[eventId]">) {
  return (
    <Suspense fallback={<Alert tone="loading" message="Loading event…" />}>
      <EventDetailsContent params={params} />
    </Suspense>
  );
}
