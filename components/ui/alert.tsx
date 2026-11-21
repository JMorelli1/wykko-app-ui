import type { ReactNode } from "react";
import styles from "./alert.module.css";

type AlertProps = {
  title?: ReactNode;
  message: ReactNode;
  tone?: "error" | "success" | "warning";
};

export function Alert({ title, message, tone = "error" }: AlertProps) {
  return (
    <div
      className={styles.alert}
      data-tone={tone}
      role={tone === "error" ? "alert" : "status"}
    >
      {title != null && <p className={styles.title}>{title}</p>}
      <div>{message}</div>
    </div>
  );
}
