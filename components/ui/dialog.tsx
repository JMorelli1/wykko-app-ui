"use client";

import { useEffect, type ReactNode } from "react";
import styles from "./dialog.module.css";

export function Dialog({
  title,
  children,
  onClose,
  disabled = false,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
  disabled?: boolean;
}) {
  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !disabled) onClose();
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [disabled, onClose]);
  return (
    <div className={styles.backdrop}>
      <section
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={styles.modal}
      >
        <div className={styles.dialogTitle}>
          <h2>{title}</h2>
          <button
            type="button"
            disabled={disabled}
            onClick={onClose}
            aria-label="Close dialog"
            className={styles.close}
          >
            ×
          </button>
        </div>
        {children}
      </section>
    </div>
  );
}
