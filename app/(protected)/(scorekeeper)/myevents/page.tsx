import { Alert } from "@/components/ui/alert";
import { Suspense } from "react";
import { MyEventsWorkspace } from "./_components/MyEventsWorkspace";

export const metadata = { title: "My Events | RingReady" };

export default function MyEventsPage() {
  return (
    <Suspense
      fallback={<Alert tone="loading" message="Loading assigned events…" />}
    >
      <MyEventsWorkspace />
    </Suspense>
  );
}
