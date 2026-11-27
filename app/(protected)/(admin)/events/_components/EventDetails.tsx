"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { CommonList, CommonListItem } from "@/components/CommonList";
import { PageContentHeader } from "@/components/PageContentHeader";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { LinkButton } from "@/components/ui/link-button";
import { StatusMessage } from "@/components/ui/status-message";
import { ApiError } from "@/lib/api/errors";
import { createEventClient } from "@/lib/events/client";
import {
  cacheEvent,
  eventEntriesOptions,
  eventOptions,
} from "@/lib/events/queries";
import { redirectIfSignedOut } from "@/lib/tournaments/errors";
import { useTournament } from "@/lib/tournaments/queries";
import { createUserClient } from "@/lib/users/client";
import styles from "../page.module.css";
import { AddEventCompetitorDialog } from "./AddEventCompetitorDialog";
import { AssignEventRingDialog } from "./AssignEventRingDialog";
import { EditEventDialog } from "./EventDialogs";
import { eventNotice } from "./eventNotice";

type Action = "edit" | "add" | "ring";

export function EventDetails({
  tournamentId,
  routeId,
}: {
  tournamentId: number;
  routeId: string;
}) {
  const parsedId = Number(routeId);
  const valid = /^[1-9]\d*$/.test(routeId) && Number.isSafeInteger(parsedId);
  const eventId = valid ? parsedId : 0;

  const queryClient = useQueryClient();

  const [client] = useState(() => createEventClient(tournamentId));
  const [userClient] = useState(() => createUserClient());

  const { data: tournament } = useTournament(tournamentId);

  const [action, setAction] = useState<Action>();
  const [notice, setNotice] = useState("");

  const heading = useRef<HTMLHeadingElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  const event = useQuery({
    ...eventOptions(tournamentId, eventId),
    enabled: valid,
  });

  const scorekeepers = useQuery({
    queryKey: ["users", "scorekeepers"],
    queryFn: () => userClient.scorekeepers(),
  });

  const missing =
    event.error instanceof ApiError && event.error.status === 404;

  const saved = missing ? undefined : event.data;

  const entriesOptions = eventEntriesOptions(tournamentId, eventId);

  const entries = useQuery({
    ...entriesOptions,
    enabled: Boolean(saved),
  });

  const hasEvent = Boolean(saved);

  useEffect(() => {
    if (hasEvent) {
      heading.current?.focus();
    }
  }, [hasEvent]);

  useEffect(() => {
    [event.error, entries.error, scorekeepers.error].some(redirectIfSignedOut);
  }, [event.error, entries.error, scorekeepers.error]);

  const finalFocus = useCallback(
    () =>
      trigger.current?.isConnected && !trigger.current.disabled
        ? trigger.current
        : (heading.current ?? false),
    [],
  );

  function open(next: Action, button: HTMLButtonElement) {
    trigger.current = button;
    setNotice("");
    setAction(next);
  }

  function finish(message: string) {
    setNotice(message);
    setAction(undefined);
  }

  const back = (
    <LinkButton
      aria-label="Back to events"
      className={styles.back}
      variant="outline"
      href={`/events?tournamentId=${tournamentId}`}
    >
      <ArrowLeft aria-hidden="true" />
    </LinkButton>
  );

  const header = {
    eyebrow: "Event Setup",
    inlineActions: true,
    extraActions: back,
  };

  if (!saved) {
    return (
      <>
        <PageContentHeader {...header} title="Event details" />

        {!valid ? (
          <Alert
            title="Invalid event link."
            message="Return to Events and open an event from the list."
          />
        ) : event.isError ? (
          <Alert
            {...eventNotice(event.error, "Unable to open event.")}
            message={
              missing ? (
                "Return to Events and choose an available event."
              ) : (
                <>
                  {event.error.message}{" "}
                  <Button
                    variant="link"
                    onClick={() => void event.refetch()}
                  >
                    Try again
                  </Button>
                </>
              )
            }
          />
        ) : (
          <StatusMessage>Loading event…</StatusMessage>
        )}
      </>
    );
  }

  const ringAction =
    saved.ring == null ? "Assign ring" : "Change ring";

  const dialogControls = {
    onClose: () => setAction(undefined),
    finalFocus,
  };

  return (
    <section
      className={styles.details}
      aria-labelledby="event-heading"
    >
      <PageContentHeader
        {...header}
        title={saved.name}
        titleId="event-heading"
        titleRef={heading}
        description={tournament.name}
        actionBar={
          <Button
            className={styles.primaryOutline}
            variant="outline"
            onClick={(click) =>
              open("edit", click.currentTarget)
            }
          >
            Edit event
          </Button>
        }
      />

      {event.isError && (
        <Alert
          title="Unable to refresh event details."
          message={
            <Button
              variant="link"
              onClick={() => void event.refetch()}
            >
              Try again
            </Button>
          }
        />
      )}

      {notice && <StatusMessage>{notice}</StatusMessage>}

      <dl className={styles.summary}>
        <div>
          <dt>Assigned Ring</dt>

          <dd>
            <span>{saved.ring?.name ?? "Unassigned"}</span>

            <Button
              className={styles.ringControl}
              variant="outline"
              size="sm"
              onClick={(click) =>
                open("ring", click.currentTarget)
              }
            >
              {ringAction}
            </Button>
          </dd>
        </div>

        <div>
          <dt>Total Judge Positions</dt>
          <dd>{saved.judgeCount}</dd>
        </div>

        <div>
          <dt>Assigned Scorekeeper</dt>

          <dd>
            {scorekeepers.isPending ? (
              <StatusMessage>
                Loading scorekeepers…
              </StatusMessage>
            ) : scorekeepers.isError ? (
              <StatusMessage>
                Unable to load scorekeepers.
              </StatusMessage>
            ) : scorekeepers.data.length === 0 ? (
              <StatusMessage>
                No scorekeepers available.
              </StatusMessage>
            ) : (
              <select
  aria-label="Assigned scorekeeper"
  value={saved.scorekeeperId ?? ""}
  onChange={async (change) => {
    const value = change.target.value;
    const scorekeeperId =
      value === "" ? null : Number(value);

    await cacheEvent(
      queryClient,
      await client.assignScorekeeper(
        saved.eventId,
        scorekeeperId,
      ),
    );

    setNotice("Scorekeeper assignment updated.");
  }}
              >
                <option value="">Unassigned</option>

                {scorekeepers.data.map((scorekeeper) => (
                  <option
                    key={scorekeeper.id}
                    value={scorekeeper.id}
                  >
                    {scorekeeper.firstName &&
                    scorekeeper.lastName
                      ? `${scorekeeper.firstName} ${scorekeeper.lastName}`
                      : scorekeeper.email}
                  </option>
                ))}
              </select>
            )}
          </dd>
        </div>
      </dl>

      <section
        className={styles.competitors}
        aria-labelledby="event-competitors-heading"
      >
        <div className={styles.competitorHeader}>
          <h2 id="event-competitors-heading">
            Competitors
          </h2>

          <Button
            type="button"
            disabled={
              saved.status !== "SETUP" ||
              !entries.data ||
              entries.isError
            }
            onClick={(click) =>
              open("add", click.currentTarget)
            }
          >
            Add competitor
          </Button>
        </div>

        {saved.status !== "SETUP" && (
          <p className={styles.hint}>
            Competitors can be added while the event is in
            setup.
          </p>
        )}

        {entries.isPending && (
          <StatusMessage>
            Loading competitors…
          </StatusMessage>
        )}

        {entries.isError && (
          <Alert
            title="Unable to load event competitors."
            message={
              <Button
                variant="link"
                onClick={() => void entries.refetch()}
              >
                Try again
              </Button>
            }
          />
        )}

        {entries.data && (
          <p>
            <b>
              Total competitors: {entries.data.length}
            </b>
          </p>
        )}

        {entries.data?.length === 0 && (
          <StatusMessage>
            No competitors in this event yet.
          </StatusMessage>
        )}

        {!!entries.data?.length && (
          <div className={styles.roster}>
            <CommonList aria-label="Event competitors">
              {entries.data.map((entry) => (
                <CommonListItem
                  key={entry.eventEntryId}
                  title={`${entry.firstName} ${entry.lastName}`}
                  subtitle={`Entry #${entry.eventEntryId}`}
                />
              ))}
            </CommonList>
          </div>
        )}
      </section>

      {action === "edit" && (
        <EditEventDialog
          {...dialogControls}
          event={saved}
          onUpdate={async (
            id,
            name,
            judgeCount,
          ) => {
            await cacheEvent(
              queryClient,
              await client.update(
                id,
                name,
                judgeCount,
              ),
            );

            finish("Event updated.");
          }}
        />
      )}

      {action === "add" && entries.data && (
        <AddEventCompetitorDialog
          {...dialogControls}
          event={saved}
          entries={entries.data}
          onSuccess={() =>
            finish("Competitor added.")
          }
        />
      )}

      {action === "ring" && (
        <AssignEventRingDialog
          {...dialogControls}
          event={saved}
          onSuccess={() =>
            finish("Event ring updated.")
          }
        />
      )}
    </section>
  );
}