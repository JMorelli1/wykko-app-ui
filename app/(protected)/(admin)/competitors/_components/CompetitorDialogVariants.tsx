import { ConfiguredDialog } from "@/components/ConfiguredDialog";
import { requestMessage } from "@/components/Query/QueryBoundary";
import { Alert } from "@/components/ui/alert";
import { FormField } from "@/components/ui/form-field";
import { FormGroup, FormLayout } from "@/components/ui/form-layout";
import { CompetitorSummary, useCompetitorDetail } from "./CompetitorDetail";
import type {
  DialogControls,
  RegistrationSelection,
  SaveRegistration,
} from "./CompetitorDialog.types";
import { useRegistrationForm } from "./useRegistrationForm";
import { useEffect, useRef } from "react";

type DetailsProps = DialogControls & {
  selection: RegistrationSelection;
  tournamentName: string;
};
type FormDialogProps = DialogControls & { onSave: SaveRegistration };

export function CompetitorDetailsDialog({
  selection,
  tournamentName,
  onEdit,
  onClose,
  finalFocus,
}: DetailsProps & { onEdit: () => void }) {
  const { competitor, loading, feedback } = useCompetitorDetail(selection);

  return (
    <ConfiguredDialog
      config={{
        title: "Competitor details",
        description: "Tournament registration",
        summary: competitor && (
          <CompetitorSummary
            competitor={competitor}
            subtitle={`Registered · ${tournamentName}`}
          />
        ),
        body: competitor ? (
          <div>
            <p>
              Registration is saved under this tournament. No email address is
              required.
            </p>
            <p>Event assignment and ring placement are handled separately.</p>
          </div>
        ) : (
          loading
        ),
        feedback,
        actions: [
          { id: "close", kind: "button", label: "Close", onClick: onClose },
          {
            id: "edit",
            kind: "button",
            label: "Edit registration",
            variant: "default",
            disabled: !competitor,
            onClick: onEdit,
          },
        ],
        onClose,
        finalFocus,
      }}
    />
  );
}

export function DeleteCompetitorDialog({
  selection,
  tournamentName,
  onDelete,
  deleting,
  deleteError,
  onClose,
  finalFocus,
}: DetailsProps & {
  onDelete: () => void;
  deleting: boolean;
  deleteError: Error | null;
}) {
  const { competitor, loading, feedback } = useCompetitorDetail(
    selection,
    deleting,
  );

  return (
    <ConfiguredDialog
      config={{
        title: "Delete competitor registration?",
        description: "Tournament registration",
        summary: competitor && (
          <CompetitorSummary
            competitor={competitor}
            subtitle={`Registered · ${tournamentName}`}
          />
        ),
        body: competitor ? (
          <Alert
            tone="warning"
            message="Are you sure? This will remove the competitor from any registered events. If the competitor is recorded in any posted event scores this will be blocked."
          />
        ) : (
          loading
        ),
        feedback: deleteError ? (
          <>
            {feedback}
            <Alert
              title="Could not delete registration."
              message={requestMessage(deleteError)}
            />
          </>
        ) : (
          feedback
        ),
        actions: [
          { id: "cancel", kind: "button", label: "Cancel", onClick: onClose },
          {
            id: "delete",
            kind: "button",
            label: "Confirm deletion",
            variant: "destructive",
            disabled: !competitor,
            pending: deleting,
            pendingLabel: "Deleting…",
            onClick: onDelete,
          },
        ],
        busy: deleting,
        onClose,
        finalFocus,
      }}
    />
  );
}

export function RegisterCompetitorDialog({
  onClose,
  finalFocus,
  onSave,
}: FormDialogProps) {
  const form = useRegistrationForm(onSave);

  return (
    <ConfiguredDialog
      config={{
        title: "Register competitor",
        description: "Register a tournament competitor or walk-in.",
        body: <CompetitorRegistrationForm form={form} />,
        feedback: form.error && (
          <Alert title="Could not register competitor." message={form.error} />
        ),
        actions: [
          { id: "cancel", kind: "button", label: "Cancel", onClick: onClose },
          {
            id: "register",
            kind: "submit",
            label: "Register competitor",
            variant: "default",
            formId: form.id,
            pending: form.saving,
            pendingLabel: "Saving…",
          },
        ],
        busy: form.saving,
        onClose,
        finalFocus,
      }}
    />
  );
}

export function EditCompetitorDialog({
  selection,
  onClose,
  finalFocus,
  onSave,
}: FormDialogProps & { selection: RegistrationSelection }) {
  const detail = useCompetitorDetail(selection);
  const { competitor } = detail;
  const form = useRegistrationForm(onSave, competitor);

  return (
    <ConfiguredDialog
      config={{
        title: "Edit competitor",
        description: "Correct this competitor's saved registration.",
        body: competitor ? (
          <CompetitorRegistrationForm form={form} />
        ) : (
          detail.loading
        ),
        feedback: (
          <>
            {detail.feedback}
            {form.error && (
              <Alert title="Could not save competitor." message={form.error} />
            )}
          </>
        ),
        actions: [
          { id: "cancel", kind: "button", label: "Cancel", onClick: onClose },
          {
            id: "save",
            kind: "submit",
            label: "Save competitor",
            variant: "default",
            formId: form.id,
            pending: form.saving,
            pendingLabel: "Saving…",
            disabled: !competitor,
          },
        ],
        busy: form.saving,
        onClose,
        finalFocus,
      }}
    />
  );
}

function CompetitorRegistrationForm({
  form,
}: {
  form: ReturnType<typeof useRegistrationForm>;
}) {
  const firstInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    firstInput.current?.focus();
  }, []);
  return (
    <FormLayout
      id={form.id}
      noValidate
      onSubmit={form.submit}
      aria-busy={form.saving}
    >
      <FormGroup>
        <FormField
          ref={firstInput}
          id={`${form.id}-first-name`}
          name="firstName"
          label="First name"
          autoComplete="given-name"
          required
          disabled={form.saving}
          value={form.values.firstName}
          error={form.errors.firstName}
          onChange={(event) => form.change("firstName", event.target.value)}
        />
        <FormField
          id={`${form.id}-last-name`}
          name="lastName"
          label="Last name"
          autoComplete="family-name"
          required
          disabled={form.saving}
          value={form.values.lastName}
          error={form.errors.lastName}
          onChange={(event) => form.change("lastName", event.target.value)}
        />
      </FormGroup>
    </FormLayout>
  );
}
