import { ApiError } from "@/lib/api/errors";
import { useId, useRef, useState, type FormEvent } from "react";
import { ConfiguredDialog } from "@/components/ConfiguredDialog";
import { Alert } from "@/components/ui/alert";
import { FormField } from "@/components/ui/form-field";
import { FormLayout } from "@/components/ui/form-layout";
import {
  redirectIfSignedOut,
  tournamentNotice,
} from "@/lib/tournaments/errors";
import type { Ring, RingInput } from "@/lib/tournaments/types";

type RingField = keyof RingInput;
type FieldErrors = Partial<Record<RingField, string>>;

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
  const formId = useId();
  const nameInput = useRef<HTMLInputElement>(null);
  const locationInput = useRef<HTMLInputElement>(null);
  const inFlight = useRef(false);
  const initialLocation = ring?.location ?? "";
  const [draft, setDraft] = useState({
    name: ring?.name ?? "",
    location: initialLocation,
  });
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const actionLabel = ring ? "Save ring" : "Add ring";

  function change(field: RingField, value: string) {
    setDraft((current) => ({ ...current, [field]: value }));
    setFieldErrors((current) => ({ ...current, [field]: undefined }));
    setError("");
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current) return;
    const name = draft.name.trim();
    const location = draft.location.trim();
    const sendLocation = ring
      ? draft.location !== initialLocation
      : location !== "";
    const issues: FieldErrors = {
      name: name ? ringTextError(name, "Ring name") : "Enter a ring name.",
      location: sendLocation ? ringTextError(location, "Location") : undefined,
    };
    setFieldErrors(issues);
    setError("");
    if (issues.name || issues.location) {
      (issues.name ? nameInput : locationInput).current?.focus();
      return;
    }
    inFlight.current = true;
    setSaving(true);
    try {
      // PATCH treats an empty string as clearing the location.
      await onSave(sendLocation ? { name, location } : { name });
    } catch (error) {
      if (redirectIfSignedOut(error)) return;
      const fields = error instanceof ApiError ? error.fields : [];
      const nameError = fields.find(({ field }) => field === "name")?.message;
      const locationError = fields.find(
        ({ field }) => field === "location",
      )?.message;
      if (nameError || locationError)
        setFieldErrors({ name: nameError, location: locationError });
      else setError(saveError(error));
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  }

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
              ref={nameInput}
              id={`${formId}-name`}
              name="name"
              label="Ring name"
              required
              value={draft.name}
              disabled={saving}
              error={fieldErrors.name}
              onChange={(event) => change("name", event.target.value)}
            />
            <FormField
              ref={locationInput}
              id={`${formId}-location`}
              name="location"
              label="Location"
              value={draft.location}
              disabled={saving}
              error={fieldErrors.location}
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
