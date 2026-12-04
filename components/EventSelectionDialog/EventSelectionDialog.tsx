import {
  ConfiguredDialog,
  type DialogControls,
} from "@/components/ConfiguredDialog";
import {
  SelectionList,
  type SelectionOption,
} from "@/components/SelectionList";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FormLayout } from "@/components/ui/form-layout";
import { eventNotice } from "@/lib/events/notice";
import { useForm } from "@/lib/forms/useForm";
import { redirectIfSignedOut } from "@/lib/tournaments/errors";
import { useState, type ReactNode } from "react";

type SaveResult = {
  remaining: number[];
  title: string;
  message: ReactNode;
};

export function EventSelectionDialog({
  title,
  saveLabel = title,
  cancelLabel = "Cancel",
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
  onUnassign,
  onClose,
  finalFocus,
}: DialogControls & {
  title: string;
  saveLabel?: string;
  cancelLabel?: string;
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
  onUnassign?: () => Promise<void>;
}) {
  const available = !loading && !loadError && options.length > 0;
  const [result, setResult] = useState<SaveResult>();
  const [error, setError] = useState<ReturnType<typeof eventNotice>>();
  const [unassigning, setUnassigning] = useState(false);
  const eligibleIds = new Set(options.map(({ id }) => id));
  const form = useForm({
    initialValues: { selection: [] as number[] },
    validate: ({ selection }) => ({
      selection:
        available &&
        !blocked &&
        !unassigning &&
        selection.some((id) => eligibleIds.has(id))
          ? undefined
          : `Choose an available ${label.toLowerCase()} option.`,
    }),
    async onSave({ selection }) {
      setError(undefined);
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
      setError(eventNotice(failure, `Unable to ${title.toLowerCase()}.`));
      return undefined;
    },
  });
  const busy = form.saving || checking || unassigning;

  function changeSelection(ids: number[]) {
    setError(undefined);
    form.change("selection", ids);
  }

  async function unassign() {
    if (!onUnassign || busy || blocked) return;
    setUnassigning(true);
    setError(undefined);
    try {
      await onUnassign();
    } catch (failure) {
      if (!redirectIfSignedOut(failure))
        setError(
          eventNotice(failure, `Unable to unassign ${label.toLowerCase()}.`),
        );
    } finally {
      setUnassigning(false);
    }
  }

  const selection = form.values.selection.filter((id) => eligibleIds.has(id));
  const listProps = {
    name: "selection",
    label,
    options,
    searchLabel,
    disabled: busy,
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
                    onChange={(id) => changeSelection(id === null ? [] : [id])}
                  />
                ) : (
                  <SelectionList
                    {...listProps}
                    mode="multiple"
                    value={selection}
                    onChange={changeSelection}
                  />
                )}
              </FormLayout>
            )}
          </>
        ),
        feedback: (
          <>
            {error && <Alert {...error} />}
            {result && <Alert title={result.title} message={result.message} />}
            {extraFeedback}
          </>
        ),
        actions: [
          {
            id: "save",
            label: saveLabel,
            kind: "submit",
            formId: form.id,
            variant: "default",
            disabled: !available || blocked || selection.length === 0,
            pending: form.saving,
            pendingLabel: "Saving…",
          },
          ...(onUnassign
            ? [
                {
                  id: "unassign",
                  label: "Unassign",
                  kind: "button" as const,
                  variant: "secondary" as const,
                  disabled: blocked,
                  pending: unassigning,
                  pendingLabel: "Saving…",
                  onClick: () => void unassign(),
                },
              ]
            : []),
          {
            id: "cancel",
            label: cancelLabel,
            kind: "button",
            variant: "outline",
            onClick: onClose,
          },
        ],
        busy,
        onClose,
        finalFocus,
      }}
    />
  );
}
