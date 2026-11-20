"use client";

import { useRef, useState, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useCreateTournament } from "@/lib/tournaments/queries";
import { TournamentError, tournamentNotice } from "@/lib/tournaments/errors";
import { tournamentHref } from "@/lib/tournaments/url";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";

import styles from "./AdminOverviewPage.module.css";

export default function AdminOverviewPage() {
  const router = useRouter();
  const params = useSearchParams();
  const creation = useCreateTournament();
  const saving = creation.isPending;
  const [name, setName] = useState("");
  const [venue, setVenue] = useState("");
  const [startDate, setStartDate] = useState("");
  const [startTime, setStartTime] = useState("");
  const [error, setError] = useState("");
  const savingRef = useRef(false);

  async function saveTournament(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (savingRef.current) return;

    setError("");
    const start = new Date(`${startDate}T${startTime}:00`);
    if (Number.isNaN(start.getTime())) {
      setError("Enter a valid tournament date and time.");
      return;
    }

    savingRef.current = true;
    try {
      const saved = await creation.mutateAsync({
        name: name.trim(),
        venue: venue.trim(),
        startTimestamp: start.toISOString(),
      });
      router.push(tournamentHref("/competitors", params, saved.tournamentId));
    } catch (cause) {
      setError(
        cause instanceof TournamentError
          ? cause.fields.map((issue) => issue.message).join(" ") ||
              tournamentNotice(cause, "save").message
          : cause instanceof Error
            ? cause.message
            : "Unable to save tournament. Please try again.",
      );
    } finally {
      savingRef.current = false;
    }
  }

  return (
    <div className={styles.page}>
      <form
        onSubmit={(event) => void saveTournament(event)}
        style={{ display: "grid", gap: "20px" }}
      >
        <FormField
          id="tournament-name"
          label="Tournament Name"
          placeholder="Enter tournament name"
          required
          maxLength={255}
          value={name}
          onChange={(event) => setName(event.target.value)}
          disabled={saving}
        />

        <FormField
          id="venue"
          label="Venue"
          placeholder="Enter venue"
          required
          maxLength={255}
          value={venue}
          onChange={(event) => setVenue(event.target.value)}
          disabled={saving}
        />

        <FormField
          id="start-date"
          label="Start Date"
          type="date"
          required
          value={startDate}
          onChange={(event) => setStartDate(event.target.value)}
          disabled={saving}
        />

        <FormField
          id="start-time"
          label="Start Time"
          type="time"
          required
          value={startTime}
          onChange={(event) => setStartTime(event.target.value)}
          disabled={saving}
        />

        {error && (
          <p role="alert" style={{ color: "#b42318" }}>
            {error}
          </p>
        )}

        <div style={{ display: "flex", gap: "12px", flexWrap: "wrap" }}>
          <Button type="submit" disabled={saving}>
            {saving ? "Saving..." : "Save Tournament"}
          </Button>
          <Button
            type="button"
            variant="secondary"
            disabled={saving}
            onClick={() => router.push("/competitors")}
          >
            Cancel
          </Button>
        </div>
      </form>
    </div>
  );
}
