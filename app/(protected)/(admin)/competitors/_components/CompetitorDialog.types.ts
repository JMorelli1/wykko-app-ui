import type { DialogControls } from "@/components/ConfiguredDialog";
import type { CompetitorInput } from "@/lib/competitors/types";

export type RegistrationSelection = {
  kind: "edit" | "details" | "delete";
  tournamentId: number;
  registrationId: number;
};

export type EventsSelection = {
  kind: "events";
  tournamentId: number;
  registrationId: number;
  competitorName: string;
};

export type DialogState =
  | { kind: "closed" }
  | { kind: "register" }
  | RegistrationSelection
  | EventsSelection;

export type SaveRegistration = (input: CompetitorInput) => Promise<void>;

export interface CompetitorDialogProps extends DialogControls {
  dialog: DialogState;
  tournamentName: string;
  onSave: SaveRegistration;
  onEdit: (selection: RegistrationSelection) => void;
  onDelete: () => void;
  onEventsDone: (count: number) => void;
  deleting: boolean;
  deleteError: Error | null;
}
