import { Alert } from "@/components/ui/alert";
import { Suspense } from "react";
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
    <Suspense fallback={<Alert tone="loading" message="Loading event…" />}>
      <ScopedDetails params={params} />
    </Suspense>
  );
}
