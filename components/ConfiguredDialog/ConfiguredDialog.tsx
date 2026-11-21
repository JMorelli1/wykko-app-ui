"use client";

import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import type { DialogConfig } from "./ConfiguredDialog.types";
import styles from "./ConfiguredDialog.module.css";

export function ConfiguredDialog({ config }: { config: DialogConfig }) {
  const {
    title,
    description,
    summary,
    body,
    feedback,
    actions,
    onClose,
    busy,
    finalFocus,
  } = config;
  return (
    <Dialog {...{ title, description, onClose, busy, finalFocus }}>
      {(summary != null || body != null || feedback != null) && (
        <div className={styles.content} aria-busy={busy || undefined}>
          {summary != null && <div className={styles.summary}>{summary}</div>}
          {body}
          {feedback}
        </div>
      )}
      {!!actions?.length && (
        <footer className={styles.actions}>
          {actions.map((action) => (
            <Button
              key={action.id}
              type={action.kind === "submit" ? "submit" : "button"}
              form={action.kind === "submit" ? action.formId : undefined}
              onClick={action.kind === "button" ? action.onClick : undefined}
              variant={action.variant ?? "secondary"}
              disabled={busy || action.disabled || action.pending}
              aria-busy={action.pending || undefined}
            >
              {action.pending
                ? (action.pendingLabel ?? action.label)
                : action.label}
            </Button>
          ))}
        </footer>
      )}
    </Dialog>
  );
}
