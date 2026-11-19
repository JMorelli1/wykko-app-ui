"use client";

import { useRef, useState, type FormEvent } from "react";
import { CompetitorApiError } from "@/lib/competitors/client";
import {
  validateCompetitor,
  type Competitor,
  type CompetitorInput,
  type FieldErrors,
} from "@/lib/competitors/types";
import styles from "./RegistrationForm.module.css";

export function RegistrationForm({
  initial,
  onSave,
  onCancel,
}: {
  initial?: Competitor;
  onSave: (input: CompetitorInput) => Promise<void>;
  onCancel: () => void;
}) {
  const [form, setForm] = useState<CompetitorInput>({
    firstName: initial?.firstName ?? "",
    lastName: initial?.lastName ?? "",
  });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const inFlight = useRef(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current) return;
    const issues = validateCompetitor(form);
    setErrors(issues);
    setError("");
    if (Object.keys(issues).length > 0) return;
    inFlight.current = true;
    setSaving(true);
    try {
      await onSave({
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
      });
    } catch (ex) {
      if (ex instanceof CompetitorApiError)
        setErrors({
          firstName: ex.fieldErrors.firstName,
          lastName: ex.fieldErrors.lastName,
        });
      setError(ex instanceof Error ? ex.message : "Please try again.");
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  }
  return (
    <form onSubmit={(e) => void submit(e)} noValidate aria-busy={saving}>
      <p className={styles.muted}>
        {initial
          ? "Correct this competitor's saved registration."
          : "Register a tournament competitor or walk-in."}
      </p>
      <div className={styles.highlight}>
        <strong>
          {initial
            ? `${initial.firstName} ${initial.lastName}`
            : "New tournament competitor"}
        </strong>
        <small>Registration details</small>
      </div>
      {(
        [
          ["firstName", "First name"],
          ["lastName", "Last name"],
        ] as const
      ).map(([key, label]) => (
        <label key={key} className={styles.field}>
          <span>{label} *</span>
          <input
            name={key}
            type="text"
            value={form[key]}
            disabled={saving}
            autoComplete={key === "firstName" ? "given-name" : "family-name"}
            aria-invalid={Boolean(errors[key])}
            aria-describedby={errors[key] ? `field-${key}-error` : undefined}
            onChange={(e) => {
              setForm((old) => ({ ...old, [key]: e.target.value }));
              setErrors((old) => ({ ...old, [key]: undefined }));
            }}
          />
          {errors[key] && (
            <small
              role="alert"
              id={`field-${key}-error`}
              className={styles.errorText}
            >
              {errors[key]}
            </small>
          )}
        </label>
      ))}
      <p className={styles.muted}>
        Only first and last name are required. Event assignments are managed
        separately.
      </p>
      {error && (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      )}
      <div className={styles.actions}>
        <button type="submit" className={styles.primary} disabled={saving}>
          {saving
            ? "Saving…"
            : initial
              ? "Save competitor"
              : "Register competitor"}
        </button>
        <button
          type="button"
          className={styles.secondary}
          disabled={saving}
          onClick={onCancel}
        >
          Cancel
        </button>
      </div>
    </form>
  );
}
