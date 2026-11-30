"use client";

import { useQuery } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { useEffect } from "react";
import { CommonList, CommonListItem } from "@/components/CommonList";
import { PageContentHeader } from "@/components/PageContentHeader";
import { Alert } from "@/components/ui/alert";
import { LinkButton } from "@/components/ui/link-button";
import { StatusMessage } from "@/components/ui/status-message";
import { ApiError } from "@/lib/api/errors";
import { eventEntriesOptions, eventOptions } from "@/lib/events/queries";
import { scoreOptions } from "@/lib/scores/queries";
import { redirectIfSignedOut } from "@/lib/tournaments/errors";
import { ScoreEntryGrid } from "./ScoreEntryGrid";

export function AssignedEventDetails({
  tournamentId,
  routeId,
}: {
  tournamentId: number;
  routeId: string;
}) {
  const parsedId = Number(routeId);
  const valid = /^[1-9]\d*$/.test(routeId) && Number.isSafeInteger(parsedId);

  const eventId = valid ? parsedId : 0;

  const event = useQuery({
    ...eventOptions(tournamentId, eventId),
    enabled: valid,
  });
  const missing = event.error instanceof ApiError && event.error.status === 404;

  const saved = missing ? undefined : event.data;

  const entries = useQuery({
    ...eventEntriesOptions(tournamentId, eventId),
    enabled: Boolean(saved),
  });
  const scores = useQuery({
  ...scoreOptions(tournamentId, eventId),
  enabled: Boolean(saved),
});

  useEffect(() => {
  [event.error, entries.error, scores.error].some(redirectIfSignedOut);
}, [event.error, entries.error, scores.error]);

  if (!valid) {
    return (
      <>
        <PageContentHeader title="Event details" eyebrow="Scorekeeper" />

        <Alert
          title="Invalid event link."
          message="Return to My Events and open an assigned event."
        />
      </>
    );
  }

  if (!saved) {
    return (
      <>
        <PageContentHeader title="Event details" eyebrow="Scorekeeper" />

        {event.isError ? (
          <Alert
            title={missing ? "Event not available." : "Unable to open event."}
            message={
              missing
                ? "This event is not assigned to you or is no longer available."
                : event.error.message
            }
          />
        ) : (
          <StatusMessage>Loading event…</StatusMessage>
        )}
      </>
    );
  }

  return (
    <section aria-labelledby="scorekeeper-event-heading">
      <PageContentHeader
        title={saved.name}
        titleId="scorekeeper-event-heading"
        eyebrow="Scorekeeper"
        description="Assigned event"
        extraActions={
          <LinkButton
            variant="outline"
            href={`/myevents?tournamentId=${tournamentId}`}
            aria-label="Back to my events"
          >
            <ArrowLeft aria-hidden="true" />
          </LinkButton>
        }
      />

      <dl>
        <div>
          <dt>Assigned Ring</dt>
          <dd>{saved.ring?.name ?? "Not assigned"}</dd>
        </div>

        <div>
          <dt>Judge Positions</dt>
          <dd>{saved.judgeCount}</dd>
        </div>

        <div>
          <dt>Status</dt>
          <dd>{saved.status}</dd>
        </div>
      </dl>

      <section aria-labelledby="assigned-event-competitors">
        <h2 id="assigned-event-competitors">Competitors</h2>
              <section aria-labelledby="assigned-event-competitors">
        ...
      </section>

      <section aria-labelledby="assigned-event-scores">
        <h2 id="assigned-event-scores">Score Entry</h2>

        {scores.isPending && (
          <StatusMessage>Loading scores…</StatusMessage>
        )}

        {scores.isError && (
          <Alert
            title="Unable to load scores."
            message="Please try again."
          />
        )}

        {scores.data && entries.data && (
          <ScoreEntryGrid
            tournamentId={tournamentId}
            eventId={saved.eventId}
            judgeCount={saved.judgeCount}
            entries={entries.data}
            scores={scores.data}
            disabled={!saved.ring || saved.resultState === "PUBLISHED"}
          />
        )}

        {!saved.ring && (
          <Alert
            title="Score entry unavailable."
            message="A ring must be assigned before scores can be entered."
          />
        )}

        {saved.resultState === "PUBLISHED" && (
          <Alert
            title="Scores are locked."
            message="Unpost the event before correcting scores."
          />
        )}
      </section>

        {entries.isPending && (
          <StatusMessage>Loading competitors…</StatusMessage>
        )}

        {entries.isError && (
          <Alert
            title="Unable to load competitors."
            message="Please try again."
          />
        )}

        {entries.data?.length === 0 && (
          <StatusMessage>No competitors in this event yet.</StatusMessage>
        )}

        {!!entries.data?.length && (
          <CommonList aria-label="Event competitors">
            {entries.data.map((entry) => (
              <CommonListItem
                key={entry.eventEntryId}
                title={`${entry.firstName} ${entry.lastName}`}
                subtitle={`Entry #${entry.eventEntryId}`}
              />
            ))}
          </CommonList>
        )}
      </section>
    </section>
  );
}
