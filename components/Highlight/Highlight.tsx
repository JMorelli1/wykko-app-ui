import type { ReactNode } from "react";
import styles from "./Hightlight.module.css";

export function Highlight({
  title,
  subtitle,
  asDefinition = false,
}: {
  title: ReactNode;
  subtitle: string;
  asDefinition?: boolean;
}) {
  if (asDefinition) {
    return (
      <div className={styles.highlight}>
        <dt>{subtitle}</dt>
        <dd className={`${styles.title} ${styles.value}`}>{title}</dd>
      </div>
    );
  }

  return (
    <div className={styles.highlight}>
      <strong className={styles.title}>{title}</strong>
      <small>{subtitle}</small>
    </div>
  );
}
