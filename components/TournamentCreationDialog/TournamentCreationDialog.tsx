import {
  ConfiguredDialog,
  type DialogAction,
  type DialogConfig,
} from "@/components/ConfiguredDialog";
import { Alert } from "@/components/ui/alert";
import type { Tournament } from "@/lib/tournaments/types";
import {
  TournamentCreationForm,
  useTournamentCreationForm,
} from "./TournamentCreationForm";

type TournamentCreationDialogProps = Pick<
  DialogConfig,
  "onClose" | "finalFocus"
> &
  (
    | { tournament?: undefined; onCreated: (tournament: Tournament) => void }
    | { tournament: Tournament; onSaved: (tournament: Tournament) => void }
  );

/** Creates a tournament, or edits the one given. */
export function TournamentCreationDialog(props: TournamentCreationDialogProps) {
  const { onClose, finalFocus, tournament } = props;
  const form = useTournamentCreationForm(
    tournament ? props.onSaved : props.onCreated,
    tournament,
  );

  const cancel: DialogAction = {
    id: "cancel",
    kind: "button",
    label: "Cancel",
    onClick: onClose,
  };
  const save: DialogAction = {
    id: "save",
    kind: "submit",
    label: tournament ? "Save Changes" : "Save Tournament",
    variant: "default",
    formId: form.id,
    pending: form.saving,
    pendingLabel: "Saving…",
  };

  return (
    <ConfiguredDialog
      config={{
        title: tournament ? "Edit tournament" : "Create tournament",
        description: tournament?.name,
        body: <TournamentCreationForm form={form} />,
        feedback: form.notice && <Alert {...form.notice} />,
        actions: tournament
          ? [
              { ...save, disabled: !form.dirty },
              { ...cancel, variant: "outline" },
            ]
          : [cancel, save],
        busy: form.saving,
        onClose,
        finalFocus,
      }}
    />
  );
}
