"use client";

import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import { competitorApi } from "@/lib/competitors/client";
import type { Competitor } from "@/lib/competitors/types";
import {
  eventEntryApi,
  EventEntryApiError,
} from "@/lib/event-entries/client";
import type { EventEntry } from "@/lib/event-entries/types";
import styles from "./EventEntries.module.css";

type Props = {
  tournamentId: string;
  eventId: string | number;
  canManage: boolean;
  eventHasScores?: boolean;
  eventPosted?: boolean;
};

export default function EventEntryManager({
  tournamentId,
  eventId,
  canManage,
  eventHasScores = false,
  eventPosted = false,
}: Props) {
  const [registrations, setRegistrations] = useState<Competitor[]>([]);
  const [entries, setEntries] = useState<EventEntry[]>([]);
  const [selectedRegistrationId, setSelectedRegistrationId] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string>();
  const [messageError, setMessageError] = useState(false);

  const additionDisabled =
    !canManage || eventHasScores || eventPosted || saving;

  const existingRegistrationIds = useMemo(
    () => new Set(entries.map((entry) => String(entry.registrationId))),
    [entries],
  );

  const availableRegistrations = registrations.filter(
    (registration) =>
      !existingRegistrationIds.has(String(registration.registrationId)),
  );

  useEffect(() => {
    let active = true;

    async function load() {
      setLoading(true);
      setMessage(undefined);
      setMessageError(false);

      try {
        const [savedEntries, roster] = await Promise.all([
          eventEntryApi.list(tournamentId, eventId),
          competitorApi.list(tournamentId),
        ]);

        if (!active) return;

        setEntries(savedEntries);
        setRegistrations(roster);
      } catch (error) {
        if (!active) return;

        setMessageError(true);
        setMessage(
          error instanceof Error
            ? error.message
            : "Unable to load event entries.",
        );
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    void load();

    return () => {
      active = false;
    };
  }, [tournamentId, eventId]);

  async function handleAdd() {
    if (!selectedRegistrationId || additionDisabled) return;

    setSaving(true);
    setMessage(undefined);
    setMessageError(false);

    try {
      const saved = await eventEntryApi.create(tournamentId, eventId, {
        registrationId: selectedRegistrationId,
      });

      setEntries((previous) => [...previous, saved]);
      setSelectedRegistrationId("");
      setMessage("Competitor added to event successfully.");
    } catch (error) {
      setMessageError(true);
      setMessage(
        error instanceof EventEntryApiError
          ? error.message
          : "Unable to add competitor to this event.",
      );
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <p role="status">Loading event entries…</p>;
  }

  return (
    <section className={styles.wrapper} aria-label="Event entries">
      <header className={styles.header}>
        <div>
          <h2>Event entries</h2>
          <p className={styles.muted}>
            Tournament {tournamentId} · Event {eventId}
          </p>
        </div>
      </header>

      {message && (
        <Alert
          title={messageError ? "Event entry error" : "Event entry notice"}
          message={message}
          tone={messageError ? "error" : "success"}
        />
      )}

      {!canManage && (
        <p role="alert">
          Administrator access is required to add competitors to events.
        </p>
      )}

      {eventHasScores && (
        <p role="alert">
          Competitors cannot be added after scoring has started.
        </p>
      )}

      {eventPosted && (
        <p role="alert">
          Competitors cannot be added after event results are posted.
        </p>
      )}

      {registrations.length === 0 ? (
        <p role="status">
          No competitors are registered for this tournament.
        </p>
      ) : (
        <div className={styles.controls}>
          <label htmlFor="event-registration">Registered competitor</label>

          <select
            id="event-registration"
            className={styles.select}
            value={selectedRegistrationId}
            onChange={(event) =>
              setSelectedRegistrationId(event.target.value)
            }
            disabled={additionDisabled}
          >
            <option value="">Select a competitor</option>

            {registrations.map((registration) => {
              const alreadyEntered = existingRegistrationIds.has(
                String(registration.registrationId),
              );

              return (
                <option
                  key={String(registration.registrationId)}
                  value={String(registration.registrationId)}
                  disabled={alreadyEntered}
                >
                  {registration.firstName} {registration.lastName}
                  {alreadyEntered ? " — already entered" : ""}
                </option>
              );
            })}
          </select>

          <div className={styles.actions}>
            <Button
              onClick={() => void handleAdd()}
              disabled={
                additionDisabled ||
                !selectedRegistrationId ||
                availableRegistrations.length === 0
              }
            >
              {saving ? "Adding…" : "Add to event"}
            </Button>

            <Button
              variant="secondary"
              onClick={() => setSelectedRegistrationId("")}
              disabled={saving || !selectedRegistrationId}
            >
              Cancel
            </Button>
          </div>
        </div>
      )}

      <div className={styles.entries}>
        <h3>Current entries ({entries.length})</h3>

        {entries.length === 0 ? (
          <p role="status">No competitors have been added to this event.</p>
        ) : (
          <ul className={styles.entryList}>
            {entries.map((entry) => (
              <li key={String(entry.eventEntryId)}>
                {entry.firstName} {entry.lastName}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}