import { useId, useRef, useState, type FormEvent } from "react";

type FieldName<Values> = Extract<keyof Values, string>;
type FieldErrors<Values> = Partial<Record<FieldName<Values>, string>>;

export type FormOptions<Values, Feedback> = {
  initialValues: Values;
  validate: (values: Values) => FieldErrors<Values>;
  onSave: (values: Values) => Promise<void>;
  onSaveError: (
    failure: unknown,
  ) => { errors?: FieldErrors<Values>; error?: Feedback } | undefined;
  clearErrorOnChange?: boolean;
};

/** Use matching field names on form controls to enable validation focus. */
export function useForm<Values extends object, Feedback>({
  initialValues,
  validate,
  onSave,
  onSaveError,
  clearErrorOnChange = false,
}: FormOptions<Values, Feedback>) {
  const id = useId();
  const [draft, setDraft] = useState<Values>();
  const [errors, setErrors] = useState<FieldErrors<Values>>({});
  const [error, setError] = useState<Feedback>();
  const [saving, setSaving] = useState(false);
  const inFlight = useRef(false);
  const values = draft ?? initialValues;

  function change<Field extends FieldName<Values>>(
    field: Field,
    value: Values[Field],
  ) {
    setDraft((current) => ({ ...(current ?? initialValues), [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
    if (clearErrorOnChange) setError(undefined);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current) return;

    const issues = validate(values);
    setErrors(issues);
    setError(undefined);
    const invalidFields = new Set(
      Object.entries(issues)
        .filter(([, message]) => Boolean(message))
        .map(([field]) => field),
    );
    if (invalidFields.size) {
      const firstInvalid = Array.from(event.currentTarget.elements).find(
        (element): element is HTMLElement =>
          element instanceof HTMLElement &&
          invalidFields.has(element.getAttribute("name") ?? ""),
      );
      firstInvalid?.focus();
      return;
    }

    inFlight.current = true;
    setDraft(values);
    setSaving(true);
    try {
      await onSave(values);
    } catch (failure) {
      const feedback = onSaveError(failure);
      if (feedback?.errors) setErrors(feedback.errors);
      setError(() => feedback?.error);
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  }

  return { id, values, errors, error, saving, change, submit };
}

export type FormState<Values extends object, Feedback = string> = ReturnType<
  typeof useForm<Values, Feedback>
>;
