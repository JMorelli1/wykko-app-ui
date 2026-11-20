import { useId, useRef, useState, type FormEvent } from "react";
import { CompetitorApiError } from "@/lib/competitors/client";
import {
  validateCompetitor,
  type CompetitorInput,
  type FieldErrors,
} from "@/lib/competitors/types";
import type { SaveRegistration } from "./CompetitorDialog.types";

const emptyValues: CompetitorInput = { firstName: "", lastName: "" };

export function useRegistrationForm(
  onSave: SaveRegistration,
  initial: CompetitorInput = emptyValues,
) {
  const id = useId();
  const [draft, setDraft] = useState<CompetitorInput>();
  const [errors, setErrors] = useState<FieldErrors>({});
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const inFlight = useRef(false);
  const values = draft ?? initial;

  function change(field: keyof CompetitorInput, value: string) {
    setDraft({ ...values, [field]: value });
    setErrors((current) => ({ ...current, [field]: undefined }));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current) return;
    const form = event.currentTarget;
    const issues = validateCompetitor(values);
    setErrors(issues);
    setError("");
    const invalidField = issues.firstName
      ? "firstName"
      : issues.lastName
        ? "lastName"
        : undefined;
    if (invalidField) {
      form.querySelector<HTMLInputElement>(`[name="${invalidField}"]`)?.focus();
      return;
    }
    inFlight.current = true;
    setDraft(values);
    setSaving(true);
    try {
      await onSave({
        firstName: values.firstName.trim(),
        lastName: values.lastName.trim(),
      });
    } catch (error) {
      if (error instanceof CompetitorApiError) setErrors(error.fieldErrors);
      setError(error instanceof Error ? error.message : "Please try again.");
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  }

  return { id, values, errors, error, saving, change, submit };
}
