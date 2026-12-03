"use client";

import styles from "@/components/ui/field-feedback.module.css";
import { Input } from "@/components/ui/input";
import type { EventEntry } from "@/lib/events/client";
import { createScoreClient, type SavedScore } from "@/lib/scores/client";
import { useEffect, useState } from "react";
import gridStyles from "./ScoreEntryGrid.module.css";

type ScoreEntryGridProps = {
  tournamentId: number;
  eventId: number;
  judgeCount: number;
  entries: EventEntry[];
  scores: SavedScore[];
  disabled?: boolean;
  describedBy?: string;
  onSaved?: (score: SavedScore) => void;
  onCompleteChange?: (complete: boolean) => void;
  onSavePendingChange?: (change: 1 | -1) => void;
};

function fieldKey(entryId: number, judgeChairNumber: number) {
  return `${entryId}-${judgeChairNumber}`;
}

export function ScoreEntryGrid({
  tournamentId,
  eventId,
  judgeCount,
  entries,
  scores,
  disabled = false,
  describedBy,
  onSaved,
  onCompleteChange,
  onSavePendingChange,
}: ScoreEntryGridProps) {
  const [values, setValues] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState<Record<string, boolean>>({});
  const judgePositions = Array.from(
    { length: judgeCount },
    (_, index) => index + 1,
  );

  const confirmed = Object.fromEntries(
    scores.map((score) => [
      fieldKey(score.eventEntryId, score.judgeChairNumber),
      String(score.score),
    ]),
  );
  const isConfirmed = (key: string) =>
    confirmed[key] !== undefined &&
    values[key] === undefined &&
    !errors[key] &&
    !saving[key];
  const complete =
    entries.length > 0 &&
    entries.every((entry) =>
      judgePositions.every((chair) =>
        isConfirmed(fieldKey(entry.eventEntryId, chair)),
      ),
    );
  useEffect(() => {
    onCompleteChange?.(complete);
  }, [complete, onCompleteChange]);
  // Don't leave the parent believing scores are complete once the grid is gone.
  useEffect(() => () => onCompleteChange?.(false), [onCompleteChange]);

  async function saveScore(
    entryId: number,
    judgeChairNumber: number,
    rawValue: string,
  ) {
    const key = fieldKey(entryId, judgeChairNumber);
    if (disabled || saving[key] || values[key] === undefined) return;
    rawValue = rawValue.trim().replace(",", ".");

    if (rawValue.trim() === "") {
      if (confirmed[key] !== undefined) {
        setErrors((current) => ({
          ...current,
          [key]: "Enter a replacement score.",
        }));
        return;
      }
      setErrors((current) => {
        const next = { ...current };
        delete next[key];
        return next;
      });
      return;
    }

    const score = Number(rawValue);

    if (
      !Number.isFinite(score) ||
      score < 0 ||
      score > 10 ||
      !/^\d+(?:\.\d{1,3})?$/.test(rawValue)
    ) {
      setErrors((current) => ({
        ...current,
        [key]: "Enter a score from 0 to 10 with up to 3 decimal places.",
      }));
      return;
    }

    setErrors((current) => {
      const next = { ...current };
      delete next[key];
      return next;
    });

    setSaving((current) => ({
      ...current,
      [key]: true,
    }));

    onSavePendingChange?.(1);
    try {
      const saved = await createScoreClient(tournamentId, eventId).save(
        entryId,
        judgeChairNumber,
        score,
      );

      onSaved?.(saved);
      setValues((current) => {
        const next = { ...current };
        if (onSaved) delete next[key];
        else next[key] = String(saved.score);
        return next;
      });
    } catch (error) {
      setErrors((current) => ({
        ...current,
        [key]:
          error instanceof Error ? error.message : "Unable to save this score.",
      }));
    } finally {
      onSavePendingChange?.(-1);
      setSaving((current) => ({
        ...current,
        [key]: false,
      }));
    }
  }

  return (
    <div
      className={gridStyles.cards}
      role="region"
      aria-label="Competitor scores"
      aria-describedby={describedBy}
    >
      {entries.map((entry) => {
        const name = `${entry.firstName} ${entry.lastName}`;
        const headingId = `score-${eventId}-${entry.eventEntryId}-name`;

        return (
          <section
            key={entry.eventEntryId}
            className={gridStyles.card}
            aria-labelledby={headingId}
          >
            <header>
              <h3 id={headingId}>{name}</h3>
              <small>
                {
                  judgePositions.filter((chair) =>
                    isConfirmed(fieldKey(entry.eventEntryId, chair)),
                  ).length
                }{" "}
                of {judgeCount} judge scores saved
              </small>
            </header>
            <div className={gridStyles.judges}>
              {judgePositions.map((judgeChairNumber) => {
                const key = fieldKey(entry.eventEntryId, judgeChairNumber);
                const inputId = `score-${eventId}-${key}`;

                return (
                  <div key={judgeChairNumber} className={gridStyles.field}>
                    <label htmlFor={inputId}>Judge {judgeChairNumber}</label>
                    <Input
                      id={inputId}
                      type="text"
                      inputMode="decimal"
                      value={values[key] ?? confirmed[key] ?? ""}
                      onKeyDown={(e) => {
                        if (e.key !== "Enter") return;
                        e.preventDefault();
                        const fields = Array.from(
                          e.currentTarget
                            .closest('[role="region"]')
                            ?.querySelectorAll<HTMLInputElement>(
                              "input:enabled",
                            ) ?? [],
                        );
                        const next =
                          fields[fields.indexOf(e.currentTarget) + 1];
                        if (next) next.focus();
                        else e.currentTarget.blur();
                      }}
                      disabled={disabled || saving[key]}
                      aria-label={`${name}, Judge ${judgeChairNumber}`}
                      aria-invalid={Boolean(errors[key])}
                      aria-describedby={
                        errors[key] ? `${inputId}-error` : undefined
                      }
                      onChange={(event) => {
                        const value = event.target.value;

                        setValues((current) => ({
                          ...current,
                          [key]: value,
                        }));
                      }}
                      onBlur={(event) =>
                        void saveScore(
                          entry.eventEntryId,
                          judgeChairNumber,
                          event.target.value,
                        )
                      }
                    />

                    {saving[key] && (
                      <div className={styles.pending} role="status">
                        Saving…
                      </div>
                    )}

                    {errors[key] && (
                      <div
                        className={styles.error}
                        id={`${inputId}-error`}
                        role="alert"
                      >
                        <span className="sr-only">
                          {name}, Judge {judgeChairNumber}:
                        </span>{" "}
                        {errors[key]}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}
