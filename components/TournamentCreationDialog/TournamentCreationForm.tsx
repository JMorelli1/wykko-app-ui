import { FormField } from "@/components/ui/form-field";
import { FormHint, FormLayout } from "@/components/ui/form-layout";
import { ApiError } from "@/lib/api/errors";
import type { AuthNotice } from "@/lib/auth/errors";
import { timeZoneLabel } from "@/lib/tournaments/datetime";
import {
  redirectIfSignedOut,
  tournamentNotice,
} from "@/lib/tournaments/errors";
import {
  FORM_FIELD_ORDER,
  MAX_TEXT_LENGTH,
  selectedInstantMs,
  tournamentApiFieldErrors,
  validateTournamentForm,
  type TournamentFormErrors,
  type TournamentFormField,
  type TournamentFormValues,
} from "@/lib/tournaments/form";
import { useCreateTournament } from "@/lib/tournaments/queries";
import type { Tournament } from "@/lib/tournaments/types";
import { useBrowserTimeZone } from "@/lib/tournaments/use-browser-time-zone";
import { useId, useRef, useState, type FormEvent } from "react";

const fields = {
  name: { label: "Tournament Name", type: "text", maxLength: MAX_TEXT_LENGTH },
  venue: { label: "Venue", type: "text", maxLength: MAX_TEXT_LENGTH },
  date: { label: "Start Date", type: "date" },
  time: { label: "Start Time", type: "time" },
};

export function useTournamentCreationForm(
  onCreated: (tournament: Tournament) => void,
) {
  const id = useId();
  const zone = useBrowserTimeZone() ?? "UTC";
  const creation = useCreateTournament();
  const submitting = useRef(false);
  const [values, setValues] = useState<TournamentFormValues>({
    name: "",
    venue: "",
    date: "",
    time: "",
  });
  const [errors, setErrors] = useState<TournamentFormErrors>({});
  const [notice, setNotice] = useState<AuthNotice>();

  function change(field: TournamentFormField, value: string) {
    setValues((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;

    const form = event.currentTarget;
    const { errors, request } = validateTournamentForm(values, zone);
    setErrors(errors);
    setNotice(undefined);
    if (!request) {
      const first = FORM_FIELD_ORDER.find((field) => errors[field]);
      if (first)
        form.querySelector<HTMLInputElement>(`[name="${first}"]`)?.focus();
      return;
    }

    submitting.current = true;
    let saved;
    try {
      saved = await creation.mutateAsync(request);
    } catch (error) {
      submitting.current = false;
      if (redirectIfSignedOut(error)) return;
      if (error instanceof ApiError)
        setErrors(tournamentApiFieldErrors(error.fields));
      setNotice(tournamentNotice(error, "save"));
      return;
    }
    onCreated(saved);
  }

  return {
    id,
    values,
    errors,
    notice,
    saving: creation.isPending || creation.isSuccess,
    zoneLabel: timeZoneLabel(zone, selectedInstantMs(values, zone)),
    change,
    submit,
  };
}

export function TournamentCreationForm({
  form,
}: {
  form: ReturnType<typeof useTournamentCreationForm>;
}) {
  return (
    <FormLayout
      id={form.id}
      noValidate
      onSubmit={(event) => void form.submit(event)}
    >
      {FORM_FIELD_ORDER.map((field) => (
        <FormField
          key={field}
          {...fields[field]}
          id={`${form.id}-${field}`}
          name={field}
          required
          value={form.values[field]}
          error={form.errors[field]}
          readOnly={form.saving}
          onChange={(event) => form.change(field, event.target.value)}
        />
      ))}
      <FormHint>
        Time zone: {form.zoneLabel}. Enter the start time in this time zone.
      </FormHint>
    </FormLayout>
  );
}
