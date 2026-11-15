"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, type ChangeEvent, type SyntheticEvent } from "react";
import { useSession } from "@/components/Session";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { LinkButton } from "@/components/ui/link-button";
import { AuthError, authNotice, type AuthNotice } from "@/lib/auth/errors";
import { createTournamentClient } from "@/lib/tournaments/client";
import { timeZoneLabel } from "@/lib/tournaments/datetime";
import {
  redirectIfSignedOut,
  tournamentNotice,
  TournamentError,
} from "@/lib/tournaments/errors";
import {
  FORM_FIELD_ORDER,
  selectedInstantMs,
  validateTournamentForm,
  type TournamentFormErrors,
  type TournamentFormValues,
} from "@/lib/tournaments/form";
import { canManageTournaments } from "@/lib/tournaments/permissions";
import type { FieldIssue } from "@/lib/tournaments/types";
import { useBrowserTimeZone } from "@/lib/tournaments/use-browser-time-zone";
import styles from "./TournamentForm.module.css";

const emptyValues: TournamentFormValues = {
  name: "",
  venue: "",
  date: "",
  time: "",
};

/** Show the API's own field problems next to the matching inputs. */
function apiFieldErrors(fields: FieldIssue[]): TournamentFormErrors {
  const errors: TournamentFormErrors = {};
  for (const { field, message } of fields) {
    if (field === "name" || field === "venue") errors[field] = message;
    // The start is entered as a date and a time; show its problem under the date.
    else if (field === "startTimestamp") errors.date = message;
  }
  return errors;
}

/** Create a tournament: required name, venue and start date and time, with the time zone made explicit. */
const TournamentForm = () => {
  const { account } = useSession();
  const router = useRouter();
  // Keep one client so its in-memory CSRF token survives re-renders.
  const [client] = useState(createTournamentClient);
  const browserZone = useBrowserTimeZone();
  const [values, setValues] = useState<TournamentFormValues>(emptyValues);
  const [errors, setErrors] = useState<TournamentFormErrors>({});
  const [notice, setNotice] = useState<AuthNotice>();
  const [isSubmitting, setIsSubmitting] = useState(false);
  // State updates the UI; the ref lets the handler read the latest submission status immediately.
  const submissionInProgress = useRef(false);

  // Hide the form from accounts that cannot create tournaments (the API refuses them as well).
  if (!canManageTournaments(account)) {
    return (
      <section className={styles.section}>
        <Alert {...authNotice(new AuthError("FORBIDDEN"))} />
        <LinkButton href="/admin/tournaments" variant="outline">
          Back to tournaments
        </LinkButton>
      </section>
    );
  }

  const zone = browserZone ?? "UTC";
  const preview = selectedInstantMs(values, zone);
  const zoneNote = browserZone
    ? `Time zone: ${timeZoneLabel(browserZone, preview)}. Enter the start time in this time zone.`
    : "Detecting your time zone…";

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    const { name, value } = event.target;
    setValues((current) => ({ ...current, [name]: value }));
    setErrors((current) => ({ ...current, [name]: undefined }));
  };

  const handleSubmit = async (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submissionInProgress.current) return;
    const form = event.currentTarget;

    const { errors: found, request } = validateTournamentForm(values, zone);
    if (!request) {
      setErrors(found);
      setNotice(undefined);
      const first = FORM_FIELD_ORDER.find((field) => found[field]);
      if (first)
        form.querySelector<HTMLInputElement>(`[name="${first}"]`)?.focus();
      return;
    }

    setErrors({});
    setNotice(undefined);
    submissionInProgress.current = true;
    setIsSubmitting(true);

    try {
      const saved = await client.create(request);
      // Stay disabled while navigating so a second click cannot create a duplicate.
      router.push(`/admin/tournaments/${saved.id}?created=1`);
    } catch (error) {
      if (redirectIfSignedOut(error)) return;
      // Entries stay exactly as typed, so the person only fixes what is wrong.
      setNotice(tournamentNotice(error, "save"));
      if (error instanceof TournamentError)
        setErrors(apiFieldErrors(error.fields));
      submissionInProgress.current = false;
      setIsSubmitting(false);
    }
  };

  return (
    <section
      className={styles.section}
      aria-labelledby="create-tournament-heading"
    >
      <h1 id="create-tournament-heading" className={styles.heading}>
        Create tournament
      </h1>
      <p className={styles.subtitle}>All fields are required.</p>
      {notice && <Alert {...notice} />}
      <form
        noValidate
        onSubmit={handleSubmit}
        className={styles.form}
        aria-busy={isSubmitting}
      >
        <FormField
          id="tournament-name"
          name="name"
          label="Tournament name"
          type="text"
          autoComplete="off"
          required
          value={values.name}
          onChange={handleChange}
          readOnly={isSubmitting}
          error={errors.name}
        />
        <FormField
          id="tournament-venue"
          name="venue"
          label="Venue"
          type="text"
          autoComplete="off"
          required
          value={values.venue}
          onChange={handleChange}
          readOnly={isSubmitting}
          error={errors.venue}
        />
        <div className={styles.when}>
          <FormField
            id="tournament-date"
            name="date"
            label="Start date"
            type="date"
            required
            value={values.date}
            onChange={handleChange}
            readOnly={isSubmitting}
            error={errors.date}
          />
          <FormField
            id="tournament-time"
            name="time"
            label="Start time"
            type="time"
            required
            value={values.time}
            onChange={handleChange}
            readOnly={isSubmitting}
            error={errors.time}
            aria-describedby="tournament-time-zone"
          />
        </div>
        <p id="tournament-time-zone" className={styles.note}>
          {zoneNote}
        </p>
        <div className={styles.actions}>
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting ? "Creating…" : "Create tournament"}
          </Button>
          <LinkButton href="/admin/tournaments" variant="outline">
            Cancel
          </LinkButton>
        </div>
      </form>
    </section>
  );
};

export default TournamentForm;
