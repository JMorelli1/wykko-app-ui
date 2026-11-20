"use client";

import { Dialog as Primitive } from "@base-ui/react/dialog";
import { X } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "./button";
import styles from "./dialog.module.css";

export function Dialog({
  title,
  description,
  children,
  onClose,
  busy = false,
  finalFocus,
}: {
  title: string;
  description?: ReactNode;
  children: ReactNode;
  onClose: () => void;
  busy?: boolean;
  finalFocus?: Primitive.Popup.Props["finalFocus"];
}) {
  return (
    <Primitive.Root
      open
      onOpenChange={(open, event) => {
        if (open) return;
        if (busy) event.cancel();
        else onClose();
      }}
    >
      <Primitive.Portal>
        <Primitive.Backdrop className={styles.backdrop} />
        <Primitive.Popup
          className={styles.modal}
          finalFocus={finalFocus}
          initialFocus={true}
          aria-modal="true"
        >
          <header className={styles.header}>
            <div>
              <Primitive.Title className={styles.title}>
                {title}
              </Primitive.Title>
              {description != null && (
                <Primitive.Description
                  render={<div />}
                  className={styles.description}
                >
                  {description}
                </Primitive.Description>
              )}
            </div>
            <Primitive.Close
              render={<Button variant="ghost" size="icon" />}
              disabled={busy}
              aria-label="Close dialog"
            >
              <X size={18} aria-hidden="true" />
            </Primitive.Close>
          </header>
          {children}
        </Primitive.Popup>
      </Primitive.Portal>
    </Primitive.Root>
  );
}
