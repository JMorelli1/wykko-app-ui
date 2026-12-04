import { Alert } from "@/components/ui/alert";
import { Suspense } from "react";
import { AssignedEventWorkspace } from "./_components/AssignedEventWorkspace";

export const metadata = { title: "Event | RingReady" };

export default function AssignedEventPage({
  params,
}: PageProps<"/myevents/[eventId]">) {
  return (
    <Suspense fallback={<Alert tone="loading" message="Loading event…" />}>
      <AssignedEventContent params={params} />
    </Suspense>
  );
}

async function AssignedEventContent({
  params,
}: Pick<PageProps<"/myevents/[eventId]">, "params">) {
  const { eventId } = await params;
  return <AssignedEventWorkspace eventId={eventId} />;
}
