import styles from "./AssignedEventDetails.module.css";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  createEventClient,
  type SavedEvent,
  type EventEntry,
} from "@/lib/events/client";
import { eventKeys } from "@/lib/events/queries";
import { tournamentKeys } from "@/lib/tournaments/queries";
import { scoreKeys } from "@/lib/scores/queries";
import { Button } from "@/components/ui/button";
import { AssignAvailableRingDialog } from "./AssignAvailableRingDialog";
import { AddEventCompetitorDialog } from "@/app/(protected)/(admin)/events/_components/AddEventCompetitorDialog";
import { RemoveEventCompetitorDialog } from "@/app/(protected)/(admin)/events/_components/RemoveEventCompetitorDialog";

export function RingsideSetup({
  event,
  entries,
}: {
  event: SavedEvent;
  entries: EventEntry[];
}) {
  const [dialog, setDialog] = useState<"ring" | "add" | EventEntry>();
  const cache = useQueryClient();
  const [api] = useState(() => createEventClient(event.tournamentId));
  const setup = event.status === "SETUP";
  const close = () => setDialog(undefined);
  return (
    <details
      className={styles.setup}
      open={!event.ring || !entries.length || undefined}
    >
      <summary>Ring setup and roster</summary>
      {setup && (
        <div className={styles.setupActions}>
          <Button onClick={() => setDialog("ring")}>
            {event.ring ? "Move ring" : "Assign ring"}
          </Button>
          <Button onClick={() => setDialog("add")}>Add competitors</Button>
        </div>
      )}
      {!entries.length && <p>No competitors in this event yet.</p>}
      <ul className={styles.roster}>
        {entries.map((entry) => (
          <li key={entry.eventEntryId}>
            {entry.firstName} {entry.lastName}
            <Button variant="outline" onClick={() => setDialog(entry)}>
              Remove
            </Button>
          </li>
        ))}
      </ul>
      {dialog === "ring" && (
        <AssignAvailableRingDialog
          event={event}
          onClose={close}
          onSuccess={close}
        />
      )}
      {dialog === "add" && (
        <AddEventCompetitorDialog
          assigned
          event={event}
          entries={entries}
          onClose={close}
          onSuccess={close}
        />
      )}
      {typeof dialog === "object" && (
        <RemoveEventCompetitorDialog
          competitorName={dialog.firstName + " " + dialog.lastName}
          eventName={event.name}
          locked={false}
          onClose={close}
          onRemove={async () => {
            await api.removeEntry(event.eventId, dialog.eventEntryId);
            await Promise.all(
              [
                eventKeys.entries(event.tournamentId, event.eventId),
                eventKeys.detail(event.tournamentId, event.eventId),
                tournamentKeys.events(event.tournamentId),
                scoreKeys.list(event.tournamentId, event.eventId),
              ].map((queryKey) =>
                cache.invalidateQueries({ queryKey, exact: true }),
              ),
            );
            close();
          }}
        />
      )}
    </details>
  );
}
