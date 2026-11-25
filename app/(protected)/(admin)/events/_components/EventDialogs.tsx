import {
  ConfiguredDialog,
  type DialogAction,
  type DialogConfig,
  type DialogControls,
} from "@/components/ConfiguredDialog";
import { Alert } from "@/components/ui/alert";
import { FormField } from "@/components/ui/form-field";
import { FormHint, FormLayout } from "@/components/ui/form-layout";
import { StatusMessage } from "@/components/ui/status-message";
import { ApiError } from "@/lib/api/errors";
import type { SavedEvent } from "@/lib/events/client";
import { useForm, type FormState } from "@/lib/forms/useForm";
import { redirectIfSignedOut } from "@/lib/tournaments/errors";
import { useEffect, useRef, useState } from "react";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { eventNotice } from "./eventNotice";

import styles from "../page.module.css";

const judgeCountOptions = [3, 5, 7];

type EventDialogProps = DialogControls & {
  event: SavedEvent;
  loadEvent?: (id: number) => Promise<SavedEvent>;
  onRefresh?: (event: SavedEvent) => void;
};

function useEventForDialog({ event, loadEvent, onRefresh }: EventDialogProps) {
  const id = event.eventId;
  const [freshEvent, setFreshEvent] = useState<SavedEvent>();
  const [loadError, setLoadError] = useState<ReturnType<typeof eventNotice>>();
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!loadEvent) return;
    let active = true;
    loadEvent(id).then(
      (saved) => {
        if (!active) return;
        setFreshEvent(saved);
        onRefresh?.(saved);
      },
      (failure: unknown) => {
        if (active && !redirectIfSignedOut(failure))
          setLoadError(eventNotice(failure, "Unable to open event."));
      },
    );
    return () => {
      active = false;
    };
  }, [attempt, id, loadEvent, onRefresh]);

  function retry() {
    setLoadError(undefined);
    setAttempt((count) => count + 1);
  }

  return {
    event: loadEvent ? freshEvent : event,
    loadError,
    retry,
  };
}

function EventDialog({
  dialog,
  config,
}: {
  dialog?: ReturnType<typeof useEventForDialog>;
  config: DialogConfig;
}) {
  const waitingForEvent = dialog !== undefined && !dialog.event;
  const actions: DialogAction[] = [];
  if (!waitingForEvent) actions.push(...(config.actions ?? []));
  if (dialog?.loadError)
    actions.push({
      id: "retry",
      kind: "button",
      label: "Try again",
      onClick: dialog.retry,
      variant: "default",
    });
  actions.push({
    id: "cancel",
    kind: "button",
    label: "Cancel",
    variant: "outline",
    onClick: config.onClose,
  });

  return (
    <ConfiguredDialog
      config={{
        ...config,
        body: waitingForEvent
          ? !dialog.loadError && <StatusMessage>Loading event…</StatusMessage>
          : config.body,
        feedback: dialog?.loadError ? (
          <Alert {...dialog.loadError} />
        ) : (
          config.feedback
        ),
        actions,
      }}
    />
  );
}

export function CreateEventDialog({
  onCreate,
  ...controls
}: DialogControls & {
  onCreate: (name: string, judgeCount: number) => Promise<void>;
}) {
  return (
    <EventFormDialog
      {...controls}
      title="Create event"
      formLabel="Create event"
      initialValues={{ name: "", judgeCount: 3 }}
      onSave={onCreate}
    />
  );
}

export function EditEventDialog({
  onUpdate,
  ...props
}: EventDialogProps & {
  onUpdate: (id: number, name: string, judgeCount: number) => Promise<void>;
}) {
  const { onClose, finalFocus } = props;
  const dialog = useEventForDialog(props);
  const event = dialog.event;
  const initialValues = {
    name: event?.name ?? props.event.name,
    judgeCount: event?.judgeCount ?? props.event.judgeCount,
  };

  return (
    <EventFormDialog
      dialog={dialog}
      title="Edit event"
      formLabel="Rename event"
      initialValues={initialValues}
      onClose={onClose}
      finalFocus={finalFocus}
      onSave={async (name, judgeCount) => {
        if (!event) return;
        if (name === event.name && judgeCount === event.judgeCount) onClose();
        else await onUpdate(event.eventId, name, judgeCount);
      }}
    />
  );
}

function EventFormDialog({
  dialog,
  title,
  formLabel,
  initialValues,
  onClose,
  finalFocus,
  onSave,
}: DialogControls & {
  dialog?: ReturnType<typeof useEventForDialog>;
  title: string;
  formLabel: string;
  initialValues: { name: string; judgeCount: number };
  onSave: (name: string, judgeCount: number) => Promise<void>;
}) {
  const form = useForm({
    initialValues,
    validate: ({ name, judgeCount }) => ({
      name: name.trim() ? undefined : "Enter an event name.",
      judgeCount:
        Number.isInteger(judgeCount) && judgeCount > 0 && judgeCount % 2 === 1
          ? undefined
          : "Choose a valid judge count.",
    }),
    onSave: ({ name, judgeCount }) => onSave(name.trim(), judgeCount),
    onSaveError(failure) {
      if (redirectIfSignedOut(failure)) return;
      const fields = failure instanceof ApiError ? failure.fields : [];
      return {
        errors: {
          name: fields.find(({ field }) => field === "name")?.message,
          judgeCount: fields.find(({ field }) => field === "judgeCount")
            ?.message,
        },
        error: eventNotice(failure, "Unable to save event."),
      };
    },
  });

  return (
    <EventDialog
      dialog={dialog}
      config={{
        title,
        onClose,
        finalFocus,
        body: (
          <EventForm
            form={form}
            label={formLabel}
            initialJudgeCount={initialValues.judgeCount}
          />
        ),
        busy: form.saving,
        feedback: form.error && <Alert {...form.error} />,
        actions: [
          {
            id: "save",
            kind: "submit",
            label: "Save event",
            variant: "default",
            formId: form.id,
            pending: form.saving,
            pendingLabel: "Saving…",
          },
        ],
      }}
    />
  );
}

export function DeleteEventDialog({
  onDelete,
  ...props
}: EventDialogProps & { onDelete: (id: number) => Promise<void> }) {
  const { event: selectedEvent, onClose, finalFocus } = props;
  const dialog = useEventForDialog(props);
  const { event } = dialog;
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<ReturnType<typeof eventNotice>>();
  const inFlight = useRef(false);

  async function remove(id: number) {
    if (inFlight.current) return;
    inFlight.current = true;
    setPending(true);
    setError(undefined);
    try {
      await onDelete(id);
    } catch (failure) {
      if (!redirectIfSignedOut(failure))
        setError(eventNotice(failure, "Unable to delete event."));
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  }

  return (
    <EventDialog
      dialog={dialog}
      config={{
        title: `Delete ${(event ?? selectedEvent).name}?`,
        description: "Events with entries or scores cannot be deleted.",
        onClose,
        finalFocus,
        busy: pending,
        feedback: error && <Alert {...error} />,
        actions: event && [
          {
            id: "delete",
            kind: "button",
            label: "Confirm deletion",
            variant: "destructive",
            pending,
            pendingLabel: "Deleting…",
            onClick: () => void remove(event.eventId),
          },
        ],
      }}
    />
  );
}

function EventForm({
  form,
  label,
  initialJudgeCount,
}: {
  form: FormState<
    { name: string; judgeCount: number },
    ReturnType<typeof eventNotice>
  >;
  label: string;
  initialJudgeCount: number;
}) {
  const options = judgeCountOptions.includes(initialJudgeCount)
    ? judgeCountOptions
    : [initialJudgeCount, ...judgeCountOptions];
  const judgeCountErrorId = `${form.id}-judge-count-error`;

  return (
    <FormLayout
      id={form.id}
      onSubmit={form.submit}
      noValidate
      aria-label={label}
      aria-busy={form.saving}
    >
      <FormField
        id={`${form.id}-name`}
        name="name"
        label="Event name"
        value={form.values.name}
        required
        disabled={form.saving}
        error={form.errors.name}
        onChange={(input) => form.change("name", input.target.value)}
      />
      <ToggleGroup
        className={styles.judgeOpts}
        orientation="vertical"
        spacing={2}
        variant="outline"
        aria-label="Judge count"
        aria-invalid={form.errors.judgeCount ? true : undefined}
        aria-describedby={
          form.errors.judgeCount ? judgeCountErrorId : undefined
        }
        disabled={form.saving}
        value={[String(form.values.judgeCount)]}
        onValueChange={([value]) => {
          if (value !== undefined) form.change("judgeCount", Number(value));
        }}
      >
        {options.map((count) => (
          <ToggleGroupItem key={count} value={String(count)}>
            {count} {count === 1 ? "Judge" : "Judges"}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      {form.errors.judgeCount && (
        <FormHint id={judgeCountErrorId}>{form.errors.judgeCount}</FormHint>
      )}
    </FormLayout>
  );
}
