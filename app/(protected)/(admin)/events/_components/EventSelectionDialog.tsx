import type { ReactNode } from "react";
import {
  ConfiguredDialog,
  type DialogControls,
} from "@/components/ConfiguredDialog";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FormGroup, FormLayout } from "@/components/ui/form-layout";
import { StatusMessage } from "@/components/ui/status-message";
import { useForm } from "@/lib/forms/useForm";
import { redirectIfSignedOut } from "@/lib/tournaments/errors";
import styles from "../page.module.css";
import { eventNotice } from "./eventNotice";

type Option = { id: number; label: string };

export function EventSelectionDialog({
  title,
  eventName,
  description,
  summary,
  label,
  options,
  empty,
  loading,
  loadError,
  onRetry,
  onSave,
  saveLabel,
  note,
  onClose,
  finalFocus,
}: DialogControls & {
  title: string;
  eventName: string;
  description?: string;
  summary?: ReactNode;
  label: string;
  options: Option[];
  empty: string;
  loading: boolean;
  loadError: Error | null;
  onRetry: () => void;
  onSave: (id: number) => Promise<void>;
  saveLabel?: string;
  note?: ReactNode;
}) {
  const available = !loading && !loadError && options.length > 0;
  const form = useForm({
    initialValues: { selection: "" },
    clearErrorOnChange: true,
    validate: ({ selection }) => ({
      selection:
        available && options.some(({ id }) => String(id) === selection)
          ? undefined
          : `Choose an available ${label.toLowerCase()}.`,
    }),
    onSave: ({ selection }) => onSave(Number(selection)),
    onSaveError(failure) {
      if (redirectIfSignedOut(failure)) return;
      return {
        error: eventNotice(failure, `Unable to ${title.toLowerCase()}.`),
      };
    },
  });
  const selectId = `${form.id}-selection`;

  return (
    <ConfiguredDialog
      config={{
        title,
        description: description ?? eventName,
        summary,
        body: (
          <>
            {loading && <StatusMessage>Loading options…</StatusMessage>}
            {loadError && (
              <Alert
                title={`Unable to load ${label.toLowerCase()} options.`}
                message={
                  <>
                    {loadError.message} {" "}
                    <Button variant="link" onClick={onRetry}>
                      Try again
                    </Button>
                  </>
                }
              />
            )}
            {!loading && !loadError && options.length === 0 && (
              <StatusMessage>{empty}</StatusMessage>
            )}
            {available && (
              <FormLayout id={form.id} onSubmit={form.submit}>
                <FormGroup>
                  <label htmlFor={selectId}>{label}</label>
                  <select
                    className={styles.select}
                    id={selectId}
                    name="selection"
                    value={form.values.selection}
                    onChange={(event) =>
                      form.change("selection", event.target.value)
                    }
                    disabled={form.saving}
                    aria-invalid={Boolean(form.errors.selection)}
                    aria-describedby={
                      form.errors.selection ? `${selectId}-error` : undefined
                    }
                  >
                    <option value="">Select {label.toLowerCase()}</option>
                    {options.map(({ id, label }) => (
                      <option key={id} value={id}>
                        {label}
                      </option>
                    ))}
                  </select>
                  {form.errors.selection && (
                    <p role="alert" id={`${selectId}-error`}>
                      {form.errors.selection}
                    </p>
                  )}
                </FormGroup>
              </FormLayout>
            )}
            {note && <div className={styles.dialogNote}>{note}</div>}
          </>
        ),
        feedback: form.error && <Alert {...form.error} />,
        actions: [
          {
            id: "save",
            label: saveLabel ?? title,
            kind: "submit",
            formId: form.id,
            variant: "default",
            disabled:
              !available ||
              !options.some(({ id }) => String(id) === form.values.selection),
            pending: form.saving,
            pendingLabel: "Saving…",
          },
          {
            id: "cancel",
            label: "Cancel",
            kind: "button",
            variant: "outline",
            onClick: onClose,
          },
        ],
        busy: form.saving,
        onClose,
        finalFocus,
      }}
    />
  );
}
