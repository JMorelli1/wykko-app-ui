import type { DialogConfig } from "@/components/ConfiguredDialog";
import type { CompetitorInput } from "@/lib/competitors/types";

export type RegistrationSelection = {
  kind: "edit" | "details" | "delete";
  tournamentId: number;
  registrationId: number;
};

export type DialogState =
  { kind: "closed" } | { kind: "register" } | RegistrationSelection;

export type DialogControls = Pick<DialogConfig, "onClose" | "finalFocus">;
export type SaveRegistration = (input: CompetitorInput) => Promise<void>;

export interface CompetitorDialogProps extends DialogControls {
  dialog: DialogState;
  tournamentName: string;
  onSave: SaveRegistration;
  onEdit: (selection: RegistrationSelection) => void;
  onDelete: () => void;
  deleting: boolean;
  deleteError: Error | null;
}
