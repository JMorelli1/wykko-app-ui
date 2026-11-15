import type { ReactNode } from "react";
import styles from "./status-message.module.css";

/** A non-blocking status line such as "Loading…". */
export function StatusMessage({ children }: { children: ReactNode }) {
  return (
    <p className={styles.status} role="status" aria-live="polite">
      {children}
    </p>
  );
}
