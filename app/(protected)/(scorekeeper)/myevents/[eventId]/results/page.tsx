import { Alert } from "@/components/ui/alert";
import { Suspense } from "react";
import { AssignedEventResultsWorkspace } from "./_components/AssignedEventResultsWorkspace";

export const metadata = { title: "Results | RingReady" };

export default function AssignedEventResultsPage({
  params,
}: PageProps<"/myevents/[eventId]/results">) {
  return (
    <Suspense fallback={<Alert tone="loading" message="Loading results…" />}>
      <AssignedEventResultsContent params={params} />
    </Suspense>
  );
}

async function AssignedEventResultsContent({
  params,
}: Pick<PageProps<"/myevents/[eventId]/results">, "params">) {
  const { eventId } = await params;
  return <AssignedEventResultsWorkspace eventId={eventId} />;
}
