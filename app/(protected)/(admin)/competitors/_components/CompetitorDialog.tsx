"use client";

import type { DialogControls } from "@/components/ConfiguredDialog";
import { useCompetitorDetail } from "./CompetitorDetail";
import type {
  CompetitorDialogProps,
  RegistrationSelection,
  SaveRegistration,
} from "./CompetitorDialog.types";
import {
  CompetitorDetailsDialog,
  DeleteCompetitorDialog,
  EditCompetitorDialog,
  RegisterCompetitorDialog,
} from "./CompetitorDialogVariants";
import { RegisterEventsDialog } from "./RegisterEventsDialog";
import { useRegistrationForm } from "./useRegistrationForm";

export function CompetitorDialog({
  dialog,
  tournamentName,
  onSave,
  onClose,
  onEdit,
  onDelete,
  onEventsDone,
  deleting,
  deleteError,
  finalFocus,
}: CompetitorDialogProps) {
  const controls = { onClose, finalFocus };
  switch (dialog.kind) {
    case "closed":
      return null;
    case "register":
      return <RegisterCompetitor {...controls} onSave={onSave} />;
    case "events":
      return (
        <RegisterEventsDialog
          key={`${dialog.tournamentId}-${dialog.registrationId}`}
          selection={dialog}
          onDone={onEventsDone}
          finalFocus={finalFocus}
        />
      );
    case "edit":
      return (
        <EditCompetitor
          key={`${dialog.tournamentId}-${dialog.registrationId}`}
          {...controls}
          selection={dialog}
          onSave={onSave}
        />
      );
    case "details":
      return (
        <CompetitorDetailsDialog
          {...controls}
          selection={dialog}
          tournamentName={tournamentName}
          onEdit={() => onEdit(dialog)}
        />
      );
    case "delete":
      return (
        <DeleteCompetitorDialog
          {...controls}
          selection={dialog}
          tournamentName={tournamentName}
          onDelete={onDelete}
          deleting={deleting}
          deleteError={deleteError}
        />
      );
  }
}

type RegistrationDialogProps = DialogControls & { onSave: SaveRegistration };

function RegisterCompetitor({ onSave, ...controls }: RegistrationDialogProps) {
  const form = useRegistrationForm(onSave);
  return <RegisterCompetitorDialog {...controls} form={form} />;
}

function EditCompetitor({
  onSave,
  selection,
  ...controls
}: RegistrationDialogProps & { selection: RegistrationSelection }) {
  const detail = useCompetitorDetail(selection);
  const form = useRegistrationForm(onSave, detail.competitor);
  return <EditCompetitorDialog {...controls} detail={detail} form={form} />;
}
