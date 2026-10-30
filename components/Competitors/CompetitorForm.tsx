"use client";

import { useRef, useState, type FormEvent } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { CompetitorApiError } from "@/lib/competitors/client";
import { validateCompetitor, type CompetitorInput, type FormErrors } from "@/lib/competitors/types";
import styles from "./Competitors.module.css";

type Props = {
  initial?: CompetitorInput;
  onSave: (input: CompetitorInput) => Promise<void>;
  onCancel: () => void;
};

export default function CompetitorForm({ initial, onSave, onCancel }: Props) {
  const [values, setValues] = useState<CompetitorInput>(initial ?? { firstName: "", lastName: "", email: "" });
  const [errors, setErrors] = useState<FormErrors>({});
  const [message, setMessage] = useState<string>();
  const [saving, setSaving] = useState(false);
  const inFlight = useRef(false);

  function change(name: keyof CompetitorInput, value: string) {
    setValues((previous) => ({ ...previous, [name]: value }));
    setErrors((previous) => ({ ...previous, [name]: undefined }));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current) return;
    const invalid = validateCompetitor(values);
    setErrors(invalid);
    setMessage(undefined);
    if (Object.keys(invalid).length) return;

    inFlight.current = true;
    setSaving(true);
    try {
      await onSave({ firstName: values.firstName.trim(), lastName: values.lastName.trim(), email: values.email.trim() });
    } catch (error) {
      if (error instanceof CompetitorApiError) {
        setErrors({
          firstName: error.fieldErrors.firstName,
          lastName: error.fieldErrors.lastName,
          email: error.fieldErrors.email,
        });
        setMessage(error.message);
      } else setMessage("Unable to save this registration. Try again.");
      // Leave values untouched so the user can correct or retry them.
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  }

  return (
    <section aria-label={initial ? "Edit registration" : "Register competitor"} className={styles.panel}>
      <h2>{initial ? "Edit registration" : "Register competitor / walk-in"}</h2>
      <p className={styles.muted}>First name, last name, and email are required.</p>
      {message && <Alert title="Unable to save registration" message={message} />}
      <form noValidate onSubmit={submit} className={styles.form} aria-busy={saving}>
        <FormField id="competitor-first" label="First name" name="firstName" required
          value={values.firstName} onChange={(e) => change("firstName", e.target.value)} error={errors.firstName} readOnly={saving} />
        <FormField id="competitor-last" label="Last name" name="lastName" required
          value={values.lastName} onChange={(e) => change("lastName", e.target.value)} error={errors.lastName} readOnly={saving} />
        <FormField id="competitor-email" label="Email" name="email" type="email" required
          value={values.email} onChange={(e) => change("email", e.target.value)} error={errors.email} readOnly={saving} />
        <div className={styles.actions}>
          <Button type="button" variant="outline" disabled={saving} onClick={onCancel}>Cancel</Button>
          <Button type="submit" disabled={saving}>{saving ? "Saving…" : "Save registration"}</Button>
        </div>
      </form>
    </section>
  );
}
