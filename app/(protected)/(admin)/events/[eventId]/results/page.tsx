import { Alert } from "@/components/ui/alert";
import { Suspense } from "react";
import { EventResultsWorkspace } from "../_components/EventResultsWorkspace";

export const metadata = { title: "Event Results | RingReady" };

async function EventResultsContent({
  params,
}: Pick<PageProps<"/events/[eventId]/results">, "params">) {
  const { eventId } = await params;
  return <EventResultsWorkspace eventId={eventId} />;
}

export default function EventResultsPage({
  params,
}: PageProps<"/events/[eventId]/results">) {
  return (
    <Suspense fallback={<Alert tone="loading" message="Loading results…" />}>
      <EventResultsContent params={params} />
    </Suspense>
  );
}
