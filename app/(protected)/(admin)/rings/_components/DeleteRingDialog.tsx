import {
    ConfiguredDialog,
    type DialogControls,
} from "@/components/ConfiguredDialog";
import { Alert } from "@/components/ui/alert";
import { redirectIfSignedOut } from "@/lib/tournaments/errors";
import { useRef, useState } from "react";

export function DeleteRingDialog({
  ringName,
  onDelete,
  onClose,
  finalFocus,
}: DialogControls & { ringName: string; onDelete: () => Promise<void> }) {
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");
  const inFlight = useRef(false);

  async function remove() {
    if (inFlight.current) return;
    inFlight.current = true;
    setDeleting(true);
    setError("");
    try {
      await onDelete();
    } catch (failure) {
      if (!redirectIfSignedOut(failure))
        setError(
          failure instanceof Error ? failure.message : "Please try again.",
        );
    } finally {
      inFlight.current = false;
      setDeleting(false);
    }
  }

  return (
    <ConfiguredDialog
      config={{
        title: `Delete ${ringName}?`,
        description: "This permanently removes the ring from this tournament.",
        feedback: error && (
          <Alert title="Could not delete ring." message={error} />
        ),
        actions: [
          {
            id: "delete",
            kind: "button",
            label: "Confirm deletion",
            variant: "destructive",
            pending: deleting,
            pendingLabel: "Deleting…",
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
        busy: deleting,
        onClose,
        finalFocus,
      }}
    />
  );
}
