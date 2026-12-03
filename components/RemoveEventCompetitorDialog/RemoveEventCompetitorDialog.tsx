import {
    ConfiguredDialog,
    type DialogControls,
} from "@/components/ConfiguredDialog";
import { Alert } from "@/components/ui/alert";
import { eventNotice } from "@/lib/events/notice";
import { redirectIfSignedOut } from "@/lib/tournaments/errors";
import { useRef, useState } from "react";

export function RemoveEventCompetitorDialog({
  locked,
  competitorName,
  eventName,
  onRemove,
  onClose,
  finalFocus,
}: DialogControls & {
  locked: boolean;
  competitorName: string;
  eventName: string;
  onRemove: () => Promise<void>;
}) {
  const [removing, setRemoving] = useState(false);
  const [error, setError] = useState<ReturnType<typeof eventNotice>>();
  const inFlight = useRef(false);

  async function remove() {
    if (locked || inFlight.current) return;
    inFlight.current = true;
    setRemoving(true);
    setError(undefined);
    try {
      await onRemove();
    } catch (failure) {
      if (!redirectIfSignedOut(failure))
        setError(
          eventNotice(failure, "Could not remove competitor.", "Competitor"),
        );
    } finally {
      inFlight.current = false;
      setRemoving(false);
    }
  }

  return (
    <ConfiguredDialog
      config={{
        title: `Remove ${competitorName}?`,
        description: `Remove this competitor from ${eventName}.`,
        body: (
          <Alert
            tone="warning"
            message="Their scores for this event will be deleted and results will need to be recalculated. Their tournament registration and entries in other events are kept."
          />
        ),
        feedback: error && (
          <Alert title={error.title} message={error.message} />
        ),
        actions: [
          {
            id: "cancel",
            kind: "button",
            label: "Cancel",
            variant: "outline",
            onClick: onClose,
          },
          {
            id: "remove",
            kind: "button",
            label: "Confirm removal",
            variant: "destructive",
            disabled: locked,
            pending: removing,
            pendingLabel: "Removing…",
            onClick: () => void remove(),
          },
        ],
        busy: removing,
        onClose,
        finalFocus,
      }}
    />
  );
}
