import type { AuthNotice } from "@/lib/auth/errors";
import styles from "./alert.module.css";

export function Alert({ title, message, tone = "error" }: AuthNotice) {
  return (
    <div
      className={styles.alert}
      data-tone={tone}
      role={tone === "error" ? "alert" : "status"}
    >
      <p className={styles.title}>{title}</p>
      <p>{message}</p>
    </div>
  );
}
