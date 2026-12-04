import { AddEventCompetitorDialog } from "@/components/AddEventCompetitorDialog";
import { CommonList, CommonListItem } from "@/components/CommonList";
import { RemoveEventCompetitorDialog } from "@/components/RemoveEventCompetitorDialog";
import { Button } from "@/components/ui/button";
import {
  createEventClient,
  type EventEntry,
  type SavedEvent,
} from "@/lib/events/client";
import { eventKeys } from "@/lib/events/queries";
import { draftResultsOptions, scoreKeys } from "@/lib/scores/queries";
import { tournamentKeys } from "@/lib/tournaments/queries";
import { useQueryClient } from "@tanstack/react-query";
import { ChevronRight, CircleAlert } from "lucide-react";
import { useId, useState } from "react";
import { AssignAvailableRingDialog } from "../../_components/AssignAvailableRingDialog";
import styles from "./RingsideSetup.module.css";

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
  const id = useId();
  const count = entries.length;
  const competitors = `${count} ${count === 1 ? "competitor" : "competitors"}`;
  return (
    <details className={styles.setup} open={!event.ring || !count || undefined}>
      <summary>
        <ChevronRight className={styles.chevron} aria-hidden="true" />
        <span className={styles.title}>Ring setup and roster</span>
        <span className={styles.meta}>
          {event.ring ? (
            <span>{event.ring.name}</span>
          ) : (
            <span className={styles.missing}>
              <CircleAlert aria-hidden="true" />
              No ring
            </span>
          )}
          <span aria-hidden="true">·</span>
          <span>{competitors}</span>
        </span>
      </summary>

      <div className={styles.body}>
        <section className={styles.section} aria-labelledby={`${id}-ring`}>
          <div className={styles.sectionHeader}>
            <div className={styles.sectionText}>
              <h3 id={`${id}-ring`}>Ring</h3>
              <p data-empty={!event.ring || undefined}>
                {event.ring?.name ?? "Not assigned"}
              </p>
            </div>
            {setup && (
              <Button
                variant={event.ring ? "outline" : "default"}
                size="sm"
                onClick={() => setDialog("ring")}
              >
                {event.ring ? "Move ring" : "Assign ring"}
              </Button>
            )}
          </div>
        </section>

        <section
          className={styles.section}
          aria-labelledby={`${id}-competitors`}
        >
          <div className={styles.sectionHeader}>
            <div className={styles.sectionText}>
              <h3 id={`${id}-competitors`}>Competitors</h3>
              <p data-empty={!count || undefined}>
                {count
                  ? `${competitors} entered`
                  : "No competitors in this event yet."}
              </p>
            </div>
            {setup && (
              <Button
                variant={count ? "outline" : "default"}
                size="sm"
                onClick={() => setDialog("add")}
              >
                Add competitors
              </Button>
            )}
          </div>
          {count > 0 && (
            <CommonList aria-label="Event competitors">
              {entries.map((entry) => (
                <CommonListItem
                  key={entry.eventEntryId}
                  title={`${entry.firstName} ${entry.lastName}`}
                  removeLabel="Remove"
                  onRemove={() => setDialog(entry)}
                />
              ))}
            </CommonList>
          )}
        </section>
      </div>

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
                draftResultsOptions(event.tournamentId, event.eventId).queryKey,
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
