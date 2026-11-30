import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ConfiguredDialog,
  type DialogControls,
} from "@/components/ConfiguredDialog";
import { Alert } from "@/components/ui/alert";
import { StatusMessage } from "@/components/ui/status-message";
import { ApiError } from "@/lib/api/errors";
import { rosterOptions } from "@/lib/competitors/queries";
import {
  createEventClient,
  type EventEntry,
  type SavedEvent,
} from "@/lib/events/client";
import { eventEntriesOptions, eventOptions } from "@/lib/events/queries";
import { redirectIfSignedOut } from "@/lib/tournaments/errors";
import { tournamentKeys } from "@/lib/tournaments/queries";
import styles from "../page.module.css";
import { eventNotice } from "./eventNotice";

function registrationCode(id: number) {
  return `C-${String(id).padStart(3, "0")}`;
}

export function AddEventCompetitorDialog({
  event: saved,
  tournamentName,
  entries,
  onSuccess,
  onClose,
  finalFocus,
}: DialogControls & {
  event: SavedEvent;
  tournamentName: string;
  entries: EventEntry[];
  onSuccess: (addedCount: number) => void;
}) {
  const { tournamentId, eventId } = saved;
  const queryClient = useQueryClient();
  const [client] = useState(() => createEventClient(tournamentId));
  const roster = useQuery(rosterOptions(tournamentId));
  const [selected, setSelected] = useState<number[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<ReturnType<typeof eventNotice>>();
  const [savedIds, setSavedIds] = useState<number[]>([]);
  const entriesOptions = eventEntriesOptions(tournamentId, eventId);
  const entered = useMemo(
    () => new Set(entries.map(({ registrationId }) => registrationId)),
    [entries],
  );
  const options = (roster.data ?? []).filter(
    (registration) =>
      saved.status === "SETUP" &&
      registration.tournamentId === tournamentId &&
      !entered.has(registration.registrationId),
  );

  useEffect(() => {
    redirectIfSignedOut(roster.error);
  }, [roster.error]);

  function toggle(id: number, checked: boolean) {
    setSelected((current) =>
      checked
        ? current.includes(id)
          ? current
          : [...current, id]
        : current.filter((value) => value !== id),
    );
    setError(undefined);
  }

  async function addSelected() {
    if (saving || selected.length === 0) return;
    setSaving(true);
    setError(undefined);
    const added: number[] = [];

    try {
      for (const registrationId of selected) {
        try {
          const entry = await client.addEntry(eventId, registrationId);
          added.push(registrationId);
          setSavedIds((current) => [...current, registrationId]);
          await queryClient.cancelQueries({
            queryKey: entriesOptions.queryKey,
            exact: true,
          });
          queryClient.setQueryData<EventEntry[]>(
            entriesOptions.queryKey,
            (current) =>
              current?.some(
                ({ eventEntryId }) => eventEntryId === entry.eventEntryId,
              )
                ? current
                : [...(current ?? []), entry],
          );
        } catch (failure) {
          if (failure instanceof ApiError) {
            if (failure.code === "DUPLICATE_EVENT_ENTRY")
              void queryClient.refetchQueries({
                queryKey: entriesOptions.queryKey,
                exact: true,
              });
            if (failure.code === "EVENT_ENTRY_LOCKED")
              void queryClient.refetchQueries({
                queryKey: eventOptions(tournamentId, eventId).queryKey,
                exact: true,
              });
            if (failure.code === "REGISTRATION_NOT_FOUND")
              void roster.refetch();
          }
          throw failure;
        }
      }

      for (const queryKey of [
        entriesOptions.queryKey,
        tournamentKeys.events(tournamentId),
        eventOptions(tournamentId, eventId).queryKey,
      ])
        void queryClient.invalidateQueries({ queryKey, exact: true });

      onSuccess(added.length);
    } catch (failure) {
      if (!redirectIfSignedOut(failure)) {
        setError(
          eventNotice(
            failure,
            added.length > 0
              ? "Some competitors could not be added."
              : "Unable to add competitors.",
          ),
        );
        if (added.length > 0) {
          setSelected((current) => current.filter((id) => !added.includes(id)));
          void queryClient.invalidateQueries({
            queryKey: entriesOptions.queryKey,
            exact: true,
          });
        }
      }
    } finally {
      setSaving(false);
    }
  }

  const emptyMessage =
    saved.status === "SETUP"
      ? "No eligible competitors in this tournament."
      : "This event is no longer in setup.";

  return (
    <ConfiguredDialog
      config={{
        title: "Add competitors",
        description:
          "Only competitors registered for this tournament can be selected.",
        summary: (
          <div className={styles.dialogEventCard}>
            <strong>{saved.name}</strong>
            <span>{tournamentName}</span>
          </div>
        ),
        body: (
          <>
            {roster.isPending && (
              <StatusMessage>Loading competitors…</StatusMessage>
            )}
            {roster.isError && (
              <Alert
                title="Unable to load registered competitors."
                message={
                  <>
                    {roster.error.message}{" "}
                    <button
                      type="button"
                      className={styles.inlineRetry}
                      onClick={() => void roster.refetch()}
                    >
                      Try again
                    </button>
                  </>
                }
              />
            )}
            {roster.isSuccess && options.length === 0 && (
              <StatusMessage>{emptyMessage}</StatusMessage>
            )}
            {roster.isSuccess && options.length > 0 && (
              <div className={styles.competitorChoices}>
                {options.map((registration) => (
                  <label
                    key={registration.registrationId}
                    className={styles.competitorChoice}
                  >
                    <input
                      type="checkbox"
                      aria-label={`Select ${registration.firstName} ${registration.lastName}`}
                      checked={selected.includes(registration.registrationId)}
                      disabled={
                        saving || savedIds.includes(registration.registrationId)
                      }
                      onChange={(change) =>
                        toggle(
                          registration.registrationId,
                          change.currentTarget.checked,
                        )
                      }
                    />
                    <span className={styles.competitorChoiceText}>
                      <strong>
                        {registration.firstName} {registration.lastName}
                      </strong>
                      <small>
                        Registered ·{" "}
                        {registrationCode(registration.registrationId)}
                      </small>
                    </span>
                  </label>
                ))}
              </div>
            )}
            <p className={styles.registerPrompt}>
              Not registered yet?{" "}
              <Link
                href={`/competitors?tournamentId=${tournamentId}`}
                onClick={onClose}
              >
                Register competitor
              </Link>
            </p>
          </>
        ),
        feedback: error && (
          <Alert title={error.title} message={error.message} />
        ),
        actions: [
          {
            id: "add",
            label: "Add to event",
            kind: "button",
            variant: "default",
            disabled:
              saved.status !== "SETUP" ||
              roster.isPending ||
              roster.isError ||
              options.length === 0 ||
              selected.length === 0,
            pending: saving,
            pendingLabel: "Adding…",
            onClick: () => void addSelected(),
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
