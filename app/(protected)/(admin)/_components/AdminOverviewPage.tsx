"use client";

import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";

type ApiError = {
  message?: string;
  fields?: Array<{ field: string; message: string }>;
};

export default function AdminOverviewPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [venue, setVenue] = useState("");
  const [startDate, setStartDate] = useState("");
  const [startTime, setStartTime] = useState("");
  const [saving, setSaving] = useState(false);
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
    setSaving(true);
    try {
      const tokenResponse = await fetch("/api/auth/csrf", {
        credentials: "same-origin",
        cache: "no-store",
      });
      if (!tokenResponse.ok)
        throw new Error("Could not verify your session. Please sign in again.");
      const token: { token?: unknown; headerName?: unknown } =
        await tokenResponse.json();
      if (
        typeof token.token !== "string" ||
        token.token.length === 0 ||
        token.headerName !== "X-CSRF-TOKEN"
      ) {
        throw new Error(
          "The security token was invalid. Please refresh and try again.",
        );
      }

      const response = await fetch("/api/tournaments", {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        headers: {
          "Content-Type": "application/json",
          "X-CSRF-TOKEN": token.token,
        },
        body: JSON.stringify({
          name: name.trim(),
          venue: venue.trim(),
          startTimestamp: start.toISOString(),
        }),
      });

      if (!response.ok) {
        const details: ApiError | null = await response
          .json()
          .catch(() => null);
        const fieldMessage = details?.fields
          ?.map((issue) => issue.message)
          .filter(Boolean)
          .join(" ");
        throw new Error(
          fieldMessage ||
            details?.message ||
            `Unable to save tournament (HTTP ${response.status}).`,
        );
      }

      const saved: { id?: unknown } = await response.json().catch(() => ({}));
      const savedId =
        typeof saved.id === "number" &&
        Number.isSafeInteger(saved.id) &&
        saved.id > 0
          ? saved.id
          : null;
      router.push(
        savedId ? `/tournaments/${savedId}/competitors` : "/competitors",
      );
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Unable to save tournament. Please try again.",
      );
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  return (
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
  );
}
