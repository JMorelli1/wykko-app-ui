import { ApiError } from "@/lib/api/errors";
import { useState } from "react";
import { ConfiguredDialog } from "@/components/ConfiguredDialog";
import { Alert } from "@/components/ui/alert";
import { FormField } from "@/components/ui/form-field";
import { FormLayout } from "@/components/ui/form-layout";
import { useForm } from "@/lib/forms/useForm";
import {
  redirectIfSignedOut,
  tournamentNotice,
} from "@/lib/tournaments/errors";
import type { Ring, RingInput } from "@/lib/tournaments/types";

function ringTextError(value: string, label: string) {
  if (value.length > 255) return `${label} must be at most 255 characters.`;
  if (value.includes("\0")) return `${label} cannot contain a null character.`;
}

function saveError(error: unknown) {
  if (error instanceof ApiError) {
    switch (error.code) {
      case "RING_NOT_FOUND":
        return "This ring could not be found. Your changes were kept in this dialog.";
      case "RING_SAVE_FAILED":
        return "The ring could not be saved. Try again.";
      case "FORBIDDEN":
      case "INVALID_CSRF":
      case "CSRF_REFRESH_FAILED":
      case "INVALID_INPUT":
      case "TOURNAMENT_NOT_FOUND":
        return tournamentNotice(error, "save").message;
    }
  }
  return "We couldn’t confirm the ring was saved. Check the Rings list before trying again.";
}

export function RingDialog({
  tournamentName,
  ring,
  onSave,
  onClose,
  finalFocus,
}: {
  tournamentName: string;
  ring?: Ring;
  onSave: (input: RingInput) => Promise<void>;
  onClose: () => void;
  finalFocus: () => HTMLButtonElement | false;
}) {
  const [initialValues] = useState(() => ({
    name: ring?.name ?? "",
    location: ring?.location ?? "",
  }));
  const actionLabel = ring ? "Save ring" : "Add ring";

  function toInput(values: typeof initialValues): RingInput {
    const name = values.name.trim();
    const location = values.location.trim();
    const sendLocation = ring
      ? values.location !== initialValues.location
      : location !== "";
    // PATCH treats an empty string as clearing the location.
    return sendLocation ? { name, location } : { name };
  }

  const {
    id: formId,
    values,
    errors,
    error,
    saving,
    change,
    submit,
  } = useForm({
    initialValues,
    clearErrorOnChange: true,
    validate(values) {
      const { name, location } = toInput(values);
      return {
        name: name ? ringTextError(name, "Ring name") : "Enter a ring name.",
        location:
          location === undefined
            ? undefined
            : ringTextError(location, "Location"),
      };
    },
    onSave: (values) => onSave(toInput(values)),
    onSaveError(failure) {
      if (redirectIfSignedOut(failure)) return;
      const fields = failure instanceof ApiError ? failure.fields : [];
      const name = fields.find(({ field }) => field === "name")?.message;
      const location = fields.find(
        ({ field }) => field === "location",
      )?.message;
      if (name || location) return { errors: { name, location } };
      return { error: saveError(failure) };
    },
  });

  return (
    <ConfiguredDialog
      config={{
        title: ring ? "Edit ring" : "Add ring",
        description: tournamentName,
        body: (
          <FormLayout
            id={formId}
            noValidate
            onSubmit={submit}
            aria-busy={saving}
          >
            <FormField
              id={`${formId}-name`}
              name="name"
              label="Ring name"
              required
              value={values.name}
              disabled={saving}
              error={errors.name}
              onChange={(event) => change("name", event.target.value)}
            />
            <FormField
              id={`${formId}-location`}
              name="location"
              label="Location"
              value={values.location}
              disabled={saving}
              error={errors.location}
              onChange={(event) => change("location", event.target.value)}
            />
          </FormLayout>
        ),
        feedback: error && (
          <Alert title="Could not save ring." message={error} />
        ),
        actions: [
          {
            id: "save",
            kind: "submit",
            label: actionLabel,
            variant: "default",
            formId,
            pending: saving,
            pendingLabel: "Saving…",
          },
          {
            id: "cancel",
            kind: "button",
            label: "Cancel",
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
