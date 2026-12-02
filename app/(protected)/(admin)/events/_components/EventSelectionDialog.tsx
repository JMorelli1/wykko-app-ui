import {
  ConfiguredDialog,
  type DialogControls,
} from "@/components/ConfiguredDialog";
import {
  SelectionList,
  type SelectionOption,
} from "@/components/SelectionList/SelectionList";
import { useState, type ReactNode } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FormLayout } from "@/components/ui/form-layout";
import { useForm } from "@/lib/forms/useForm";
import { redirectIfSignedOut } from "@/lib/tournaments/errors";
import { eventNotice } from "./eventNotice";

type SaveResult = {
  remaining: number[];
  title: string;
  message: ReactNode;
};

export function EventSelectionDialog({
  title,
  eventName,
  label,
  options,
  mode,
  searchLabel,
  blocked = false,
  checking = false,
  extraFeedback,
  empty,
  loading,
  loadError,
  onRetry,
  onSave,
  onClose,
  finalFocus,
}: DialogControls & {
  title: string;
  eventName: string;
  label: string;
  options: SelectionOption<number>[];
  mode: "single" | "multiple";
  searchLabel?: string;
  blocked?: boolean;
  checking?: boolean;
  extraFeedback?: ReactNode;
  empty: string;
  loading: boolean;
  loadError: Error | null;
  onRetry: () => void;
  onSave: (ids: number[]) => Promise<SaveResult | void>;
}) {
  const available = !loading && !loadError && options.length > 0;
  const [result, setResult] = useState<SaveResult>();
  const eligibleIds = new Set(options.map(({ id }) => id));
  const form = useForm({
    initialValues: { selection: [] as number[] },
    clearErrorOnChange: true,
    validate: ({ selection }) => ({
      selection:
        available && !blocked && selection.some((id) => eligibleIds.has(id))
          ? undefined
          : `Choose an available ${label.toLowerCase()} option.`,
    }),
    async onSave({ selection }) {
      setResult(undefined);
      const outcome = await onSave(
        selection.filter((id) => eligibleIds.has(id)),
      );
      if (outcome) {
        form.change("selection", outcome.remaining);
        setResult(outcome);
      }
    },
    onSaveError(failure) {
      if (redirectIfSignedOut(failure)) return;
      return {
        error: eventNotice(failure, `Unable to ${title.toLowerCase()}.`),
      };
    },
  });
  const selection = form.values.selection.filter((id) => eligibleIds.has(id));
  const listProps = {
    name: "selection",
    label,
    options,
    searchLabel,
    disabled: form.saving || checking,
    error: form.errors.selection,
  };

  return (
    <ConfiguredDialog
      config={{
        title,
        description: eventName,
        body: (
          <>
            {loading && <Alert tone="loading" message="Loading options…" />}
            {loadError && (
              <Alert
                title={`Unable to load ${label.toLowerCase()} options.`}
                message={loadError.message}
                action={
                  <Button variant="link" onClick={onRetry}>
                    Try again
                  </Button>
                }
              />
            )}
            {!loading && !loadError && options.length === 0 && (
              <Alert tone="empty" message={empty} />
            )}
            {available && (
              <FormLayout id={form.id} onSubmit={form.submit}>
                {mode === "single" ? (
                  <SelectionList
                    {...listProps}
                    mode="single"
                    value={selection[0] ?? null}
                    onChange={(id) =>
                      form.change("selection", id === null ? [] : [id])
                    }
                  />
                ) : (
                  <SelectionList
                    {...listProps}
                    mode="multiple"
                    value={selection}
                    onChange={(ids) => form.change("selection", ids)}
                  />
                )}
              </FormLayout>
            )}
          </>
        ),
        feedback: (
          <>
            {form.error && <Alert {...form.error} />}
            {result && <Alert title={result.title} message={result.message} />}
            {extraFeedback}
          </>
        ),
        actions: [
          {
            id: "save",
            label: title,
            kind: "submit",
            formId: form.id,
            variant: "default",
            disabled: !available || blocked || selection.length === 0,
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
        busy: form.saving || checking,
        onClose,
        finalFocus,
      }}
    />
  );
}
