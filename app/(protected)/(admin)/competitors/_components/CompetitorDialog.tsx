"use client";

import type { CompetitorDialogProps } from "./CompetitorDialog.types";
import {
  CompetitorDetailsDialog,
  DeleteCompetitorDialog,
  EditCompetitorDialog,
  RegisterCompetitorDialog,
} from "./CompetitorDialogVariants";

export function CompetitorDialog({
  dialog,
  tournamentName,
  onSave,
  onClose,
  onEdit,
  onDelete,
  deleting,
  deleteError,
  finalFocus,
}: CompetitorDialogProps) {
  const controls = { onClose, finalFocus };

  switch (dialog.kind) {
    case "closed":
      return null;
    case "register":
      return <RegisterCompetitorDialog {...controls} onSave={onSave} />;
    case "edit":
      return (
        <EditCompetitorDialog
          key={dialog.registrationId}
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
