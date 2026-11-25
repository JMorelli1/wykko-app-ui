import { Suspense } from "react";
import { StatusMessage } from "@/components/ui/status-message";
import { ScopedEventWorkspace } from "../_components/ScopedEventWorkspace";

export const metadata = { title: "Event Details | RingReady" };

async function ScopedDetails({
  params,
}: {
  params: Promise<{ eventId: string }>;
}) {
  const { eventId } = await params;
  return <ScopedEventWorkspace eventId={eventId} />;
}

export default function EventDetailsPage({
  params,
}: PageProps<"/events/[eventId]">) {
  return (
    <Suspense fallback={<StatusMessage>Loading event…</StatusMessage>}>
      <ScopedDetails params={params} />
    </Suspense>
  );
}
