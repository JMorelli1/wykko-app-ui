import { FormField } from "@/components/ui/form-field";
import { FormHint, FormLayout } from "@/components/ui/form-layout";
import { ApiError } from "@/lib/api/errors";
import type { AuthNotice } from "@/lib/auth/errors";
import {
  instantToZonedDateTime,
  timeZoneLabel,
} from "@/lib/tournaments/datetime";
import {
  redirectIfSignedOut,
  tournamentNotice,
} from "@/lib/tournaments/errors";
import {
  changedTournamentFields,
  FORM_FIELD_ORDER,
  MAX_TEXT_LENGTH,
  selectedInstantMs,
  tournamentApiFieldErrors,
  tournamentFormChanged,
  validateTournamentForm,
  type TournamentFormErrors,
  type TournamentFormField,
  type TournamentFormValues,
} from "@/lib/tournaments/form";
import {
  useCreateTournament,
  useEditTournament,
} from "@/lib/tournaments/queries";
import type { Tournament } from "@/lib/tournaments/types";
import { useBrowserTimeZone } from "@/lib/tournaments/use-browser-time-zone";
import { useId, useRef, useState, type FormEvent } from "react";

const fields = {
  name: { label: "Tournament Name", type: "text", maxLength: MAX_TEXT_LENGTH },
  venue: { label: "Venue", type: "text", maxLength: MAX_TEXT_LENGTH },
  date: { label: "Start Date", type: "date" },
  time: { label: "Start Time", type: "time" },
};

function initialFormValues(
  tournament: Tournament | undefined,
  zone: string,
): TournamentFormValues {
  if (!tournament) return { name: "", venue: "", date: "", time: "" };
  return {
    name: tournament.name,
    venue: tournament.venue,
    ...instantToZonedDateTime(tournament.startTimestamp, zone),
  };
}

/** Creates a tournament, or edits the one given by sending only the fields that changed. */
export function useTournamentCreationForm(
  onSaved: (tournament: Tournament) => void,
  tournament?: Tournament,
) {
  const id = useId();
  const zone = useBrowserTimeZone() ?? "UTC";
  const creation = useCreateTournament();
  const edit = useEditTournament();
  const mutation = tournament ? edit : creation;
  const submitting = useRef(false);
  const [initial] = useState(() => initialFormValues(tournament, zone));
  const [values, setValues] = useState<TournamentFormValues>(initial);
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

    const changes =
      tournament && changedTournamentFields(initial, values, request);
    // Only whitespace changed, so there is nothing to send.
    if (tournament && changes && Object.keys(changes).length === 0) {
      onSaved(tournament);
      return;
    }

    submitting.current = true;
    let saved;
    try {
      saved =
        tournament && changes
          ? await edit.mutateAsync({
              id: tournament.tournamentId,
              input: changes,
            })
          : await creation.mutateAsync(request);
    } catch (error) {
      submitting.current = false;
      if (redirectIfSignedOut(error)) return;
      if (error instanceof ApiError)
        setErrors(tournamentApiFieldErrors(error.fields));
      setNotice(tournamentNotice(error, "save"));
      return;
    }
    onSaved(saved);
  }

  return {
    id,
    values,
    errors,
    notice,
    saving: mutation.isPending || mutation.isSuccess,
    dirty: tournamentFormChanged(initial, values),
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
