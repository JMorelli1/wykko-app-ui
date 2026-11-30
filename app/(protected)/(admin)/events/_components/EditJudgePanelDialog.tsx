import { useState } from "react";
import {
  ConfiguredDialog,
  type DialogControls,
} from "@/components/ConfiguredDialog";
import { Alert } from "@/components/ui/alert";
import type { SavedEvent } from "@/lib/events/client";
import { redirectIfSignedOut } from "@/lib/tournaments/errors";
import styles from "../page.module.css";
import { eventNotice } from "./eventNotice";

function eventCode(id: number) {
  return `E-${String(id).padStart(3, "0")}`;
}

export function EditJudgePanelDialog({
  event,
  onSave,
  onClose,
  finalFocus,
}: DialogControls & {
  event: SavedEvent;
  onSave: (judgeCount: number) => Promise<void>;
}) {
  const counts = Array.from(new Set([3, 5, 7, event.judgeCount])).sort(
    (a, b) => a - b,
  );
  const [selected, setSelected] = useState(event.judgeCount);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<ReturnType<typeof eventNotice>>();

  async function save() {
    if (saving || selected === event.judgeCount) {
      if (selected === event.judgeCount) onClose();
      return;
    }
    setSaving(true);
    setError(undefined);
    try {
      await onSave(selected);
      onClose();
    } catch (failure) {
      if (!redirectIfSignedOut(failure))
        setError(eventNotice(failure, "Unable to update judge panel."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <ConfiguredDialog
      config={{
        title: "Edit judge panel",
        description: "Each position identifies a judge by their chair order.",
        summary: (
          <div className={styles.dialogEventCard}>
            <strong>{event.name}</strong>
            <span>
              {eventCode(event.eventId)} · Positions belong to this event
            </span>
          </div>
        ),
        body: (
          <div
            className={styles.judgeCountChoices}
            role="group"
            aria-label="Judge count"
          >
            {counts.map((count) => (
              <button
                key={count}
                type="button"
                className={styles.judgeCountChoice}
                data-selected={selected === count}
                aria-pressed={selected === count}
                disabled={saving}
                onClick={() => setSelected(count)}
              >
                {count} judges
              </button>
            ))}
          </div>
        ),
        feedback: error && (
          <Alert title={error.title} message={error.message} />
        ),
        actions: [
          {
            id: "save",
            label: "Save panel",
            kind: "button",
            variant: "default",
            disabled: selected === event.judgeCount,
            pending: saving,
            pendingLabel: "Saving…",
            onClick: () => void save(),
          },
          {
            id: "cancel",
            label: "Cancel",
            kind: "button",
            variant: "outline",
            onClick: onClose,
          },
        ],
        busy: saving,
        onClose,
        finalFocus,
      }}
    />
  );
}
