import {
  ConfiguredDialog,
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
> & {
  onCreated: (tournament: Tournament) => void;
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
