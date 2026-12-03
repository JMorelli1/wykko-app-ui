import type { Button } from "@/components/ui/button";
import type { Dialog } from "@/components/ui/dialog";
import type { FormState } from "@/lib/forms/useForm";
import type { ComponentProps, ReactNode } from "react";

type ActionAppearance = {
  id: string;
  label: ReactNode;
  variant?: ComponentProps<typeof Button>["variant"];
  disabled?: boolean;
  pending?: boolean;
  pendingLabel?: ReactNode;
};

export type DialogAction = ActionAppearance &
  (
    { kind: "button"; onClick: () => void } | { kind: "submit"; formId: string }
  );

export interface DialogConfig {
  title: string;
  description?: ReactNode;
  summary?: ReactNode;
  body?: ReactNode;
  feedback?: ReactNode;
  actions?: readonly DialogAction[];
  onClose: () => void;
  busy?: boolean;
  finalFocus?: ComponentProps<typeof Dialog>["finalFocus"];
}

export type DialogControls = Pick<DialogConfig, "onClose" | "finalFocus">;

export type FormDialogProps<
  Values extends object,
  Feedback = string,
> = DialogControls & { form: FormState<Values, Feedback> };
