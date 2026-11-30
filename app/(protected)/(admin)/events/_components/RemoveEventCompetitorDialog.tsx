import { useRef, useState } from "react";
import {
  ConfiguredDialog,
  type DialogControls,
} from "@/components/ConfiguredDialog";
import { Alert } from "@/components/ui/alert";
import type { EventEntry } from "@/lib/events/client";
import { redirectIfSignedOut } from "@/lib/tournaments/errors";
import styles from "../page.module.css";
import { eventNotice } from "./eventNotice";

function entryCode(id: number) {
  return `EN-${String(id).padStart(3, "0")}`;
}

export function RemoveEventCompetitorDialog({
  entry,
  eventName,
  onRemove,
  onClose,
  finalFocus,
}: DialogControls & {
  entry: EventEntry;
  eventName: string;
  onRemove: () => Promise<void>;
}) {
  const competitorName = `${entry.firstName} ${entry.lastName}`;
  const [removing, setRemoving] = useState(false);
  const [error, setError] = useState<ReturnType<typeof eventNotice>>();
  const inFlight = useRef(false);

  async function remove() {
    if (inFlight.current) return;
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
        title: "Remove from this event?",
        description: "Confirm this event association change.",
        summary: (
          <div className={styles.dialogEventCard}>
            <strong>{competitorName}</strong>
            <span>
              {eventName} · {entryCode(entry.eventEntryId)}
            </span>
          </div>
        ),
        body: (
          <>
            <div className={styles.scoreNotice}>
              <strong>Event scores will be removed</strong>
              <p>
                Any raw scores recorded for this event entry will be deleted.
                Event results will need to be recalculated.
              </p>
            </div>
            <p className={styles.removeExplanation}>
              {competitorName} will leave this event&apos;s competitor list.
              Their tournament registration and other event associations will
              remain.
            </p>
          </>
        ),
        feedback: error && (
          <Alert title={error.title} message={error.message} />
        ),
        actions: [
          {
            id: "remove",
            kind: "button",
            label: "Remove competitor",
            variant: "destructive",
            pending: removing,
            pendingLabel: "Removing…",
            onClick: () => void remove(),
          },
          {
            id: "cancel",
            kind: "button",
            label: "Cancel",
            variant: "outline",
            onClick: onClose,
          },
        ],
        busy: removing,
        onClose,
        finalFocus,
      }}
    />
  );
}
