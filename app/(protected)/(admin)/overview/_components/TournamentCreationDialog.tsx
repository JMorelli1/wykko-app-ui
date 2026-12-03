import {
    ConfiguredDialog,
    type DialogConfig,
} from "@/components/ConfiguredDialog";
import { Alert } from "@/components/ui/alert";
import {
    TournamentCreationForm,
    useTournamentCreationForm,
} from "./TournamentCreationForm";

type TournamentCreationDialogProps = Pick<
  DialogConfig,
  "onClose" | "finalFocus"
> & {
  onCreated: (tournamentId: number) => void;
};

export function TournamentCreationDialog({
  onClose,
  finalFocus,
  onCreated,
}: TournamentCreationDialogProps) {
  const form = useTournamentCreationForm(onCreated);

  return (
    <ConfiguredDialog
      config={{
        title: "Create tournament",
        body: <TournamentCreationForm form={form} />,
        feedback: form.notice && <Alert {...form.notice} />,
        actions: [
          { id: "cancel", kind: "button", label: "Cancel", onClick: onClose },
          {
            id: "save",
            kind: "submit",
            label: "Save Tournament",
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
