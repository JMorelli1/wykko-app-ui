import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { type DialogControls } from "@/components/ConfiguredDialog";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { ApiError } from "@/lib/api/errors";
import {
  createEventClient,
  type SavedEvent,
  type EventEntry,
} from "@/lib/events/client";
import { redirectIfSignedOut } from "@/lib/tournaments/errors";
import {
  eligibleCompetitorsOptions,
  rosterOptions,
} from "@/lib/competitors/queries";
import { eventEntriesOptions, eventOptions } from "@/lib/events/queries";
import { tournamentKeys } from "@/lib/tournaments/queries";
import { EventSelectionDialog } from "@/components/EventSelectionDialog/EventSelectionDialog";

export function AddEventCompetitorDialog({
  event: saved,
  entries,
  assigned = false,
  onSuccess,
  ...dialogControls
}: DialogControls & {
  assigned?: boolean;
  event: SavedEvent;
  entries: EventEntry[];
  onSuccess: (count: number) => void;
}) {
  const { tournamentId, eventId } = saved;
  const queryClient = useQueryClient();
  const [client] = useState(() => createEventClient(tournamentId));
  const fullRoster = useQuery({
    ...rosterOptions(tournamentId),
    enabled: !assigned,
  });
  const eligible = useQuery({
    ...eligibleCompetitorsOptions(tournamentId, eventId),
    enabled: assigned,
  });
  const roster = assigned ? eligible : fullRoster;
  const entriesOptions = eventEntriesOptions(tournamentId, eventId);
  const entriesKey = entriesOptions.queryKey;
  const detailKey = eventOptions(tournamentId, eventId).queryKey;
  const listKey = tournamentKeys.events(tournamentId);
  const [excluded, setExcluded] = useState<ReadonlySet<number>>(new Set());
  const [eventBlocked, setEventBlocked] = useState(false);
  const [pendingVerification, setPendingVerification] = useState<{
    id: number;
    completesBatch: boolean;
    addedCount: number;
    name: string;
  }>();
  const [confirmedName, setConfirmedName] = useState<string>();
  const [verifying, setVerifying] = useState(false);
  const available = saved.status === "SETUP" && !eventBlocked;
  const entered = new Set(entries.map(({ registrationId }) => registrationId));
  const options = (roster.data ?? [])
    .filter(
      ({ registrationId, tournamentId: registrationTournament }) =>
        available &&
        registrationTournament === tournamentId &&
        !entered.has(registrationId) &&
        !excluded.has(registrationId),
    )
    .map(({ registrationId, firstName, lastName }) => ({
      id: registrationId,
      label: `${firstName} ${lastName}`,
      detail: `#${registrationId}`,
    }));

  useEffect(() => {
    redirectIfSignedOut(roster.error);
  }, [roster.error]);

  async function verifyEntries() {
    await queryClient.cancelQueries({ queryKey: entriesKey, exact: true });
    return queryClient.fetchQuery({
      ...entriesOptions,
      staleTime: 0,
      retry: false,
    });
  }

  async function retryVerification(
    verification: NonNullable<typeof pendingVerification>,
  ) {
    setVerifying(true);
    try {
      const verified = await verifyEntries();
      setPendingVerification(undefined);
      const confirmed = verified.some(
        ({ registrationId }) => registrationId === verification.id,
      );
      for (const queryKey of [listKey, detailKey])
        void queryClient.invalidateQueries({ queryKey, exact: true });
      if (confirmed && verification.completesBatch)
        onSuccess(verification.addedCount + 1);
      else if (confirmed) setConfirmedName(verification.name);
    } catch (failure) {
      redirectIfSignedOut(failure);
    } finally {
      setVerifying(false);
    }
  }

  async function addCompetitors(registrationIds: number[]) {
    setConfirmedName(undefined);
    const remaining = new Set(registrationIds);
    const additions: EventEntry[] = [];
    const unavailable = new Set<number>();
    const problems: { id: number; message: string }[] = [];
    const optionNames = new Map(
      options.map(({ id, label, detail }) => [id, `${label} (${detail})`]),
    );
    let refreshEntries = false;
    let refreshRoster = false;
    let refreshEvent = false;
    let uncertain: number | undefined;
    let signedOut: ApiError | undefined;

    for (const id of registrationIds) {
      try {
        additions.push(await client.addEntry(eventId, id));
        remaining.delete(id);
      } catch (failure) {
        const error = failure instanceof ApiError ? failure : undefined;
        const code = error?.code;
        if (code === "UNAUTHENTICATED") {
          signedOut = error;
          break;
        }

        problems.push({ id, message: error?.message ?? "Please try again." });
        if (
          code === "DUPLICATE_EVENT_ENTRY" ||
          code === "REGISTRATION_NOT_FOUND"
        ) {
          unavailable.add(id);
          remaining.delete(id);
          if (code === "DUPLICATE_EVENT_ENTRY") refreshEntries = true;
          else refreshRoster = true;
          continue;
        }

        refreshEvent =
          code === "EVENT_ENTRY_LOCKED" || code === "EVENT_NOT_FOUND";
        if (
          !error ||
          code === "CONNECTION_ERROR" ||
          code === "INVALID_RESPONSE" ||
          error.status >= 500
        )
          uncertain = id;
        break;
      }
    }

    if (refreshEvent) setEventBlocked(true);
    if (unavailable.size)
      setExcluded((current) => new Set([...current, ...unavailable]));

    if (additions.length) {
      await queryClient.cancelQueries({ queryKey: entriesKey, exact: true });
      queryClient.setQueryData<EventEntry[]>(entriesKey, (current = []) => {
        const byRegistration = new Map(
          current.map((entry) => [entry.registrationId, entry]),
        );
        for (const entry of additions)
          byRegistration.set(entry.registrationId, entry);
        return [...byRegistration.values()];
      });
    }
    if (signedOut) {
      redirectIfSignedOut(signedOut);
      return;
    }

    if (uncertain !== undefined) {
      try {
        const verified = await verifyEntries();
        const confirmed = verified.find(
          ({ registrationId }) => registrationId === uncertain,
        );
        if (confirmed) {
          additions.push(confirmed);
          remaining.delete(uncertain);
          problems.pop();
        }
      } catch (failure) {
        if (redirectIfSignedOut(failure)) return;
        setPendingVerification({
          id: uncertain,
          completesBatch: problems.length === 1 && remaining.size === 1,
          addedCount: additions.length,
          name: optionNames.get(uncertain) ?? `#${uncertain}`,
        });
      }
    }

    if (refreshRoster) void roster.refetch();
    if (additions.length || refreshEvent) {
      for (const queryKey of [listKey, detailKey])
        void queryClient.invalidateQueries({ queryKey, exact: true });
    }
    if (uncertain === undefined && (additions.length || refreshEntries))
      void queryClient.invalidateQueries({ queryKey: entriesKey, exact: true });

    if (problems.length === 0 && remaining.size === 0) {
      onSuccess(additions.length);
      return;
    }

    return {
      remaining: [...remaining],
      title: additions.length
        ? `${additions.length} added`
        : "Could not finish adding competitors",
      message: (
        <>
          {problems.length > 0 && (
            <ul>
              {problems.map(({ id, message }) => (
                <li key={id}>
                  {optionNames.get(id)}. {message}
                </li>
              ))}
            </ul>
          )}
          {remaining.size >
            problems.filter(({ id }) => remaining.has(id)).length && (
            <p>Some selected competitors were not attempted.</p>
          )}
        </>
      ),
    };
  }

  return (
    <EventSelectionDialog
      {...dialogControls}
      title="Add competitors"
      eventName={saved.name}
      label="Competitors"
      mode="multiple"
      searchLabel="Search competitors"
      options={options}
      empty={
        available
          ? "No eligible competitors in this tournament."
          : "This event is no longer in setup."
      }
      loading={roster.isPending}
      loadError={roster.error}
      onRetry={() => void roster.refetch()}
      onSave={addCompetitors}
      blocked={Boolean(pendingVerification) || verifying}
      checking={verifying}
      extraFeedback={
        pendingVerification ? (
          <Alert
            tone="warning"
            message="Refresh the event roster to confirm which competitors were added before trying again."
            action={
              <Button
                type="button"
                variant="link"
                disabled={verifying}
                onClick={() => void retryVerification(pendingVerification)}
              >
                {verifying ? "Checking roster…" : "Check roster"}
              </Button>
            }
          />
        ) : (
          confirmedName && (
            <Alert
              tone="info"
              message={`Confirmed ${confirmedName} was added.`}
            />
          )
        )
      }
    />
  );
}
