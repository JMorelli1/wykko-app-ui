import { ReactNode } from "react";
import styles from "./Hightlight.module.css";

export function Highlight({
  title,
  subtitle,
}: {
  title: ReactNode | string;
  subtitle: string;
}) {
  return (
    <div className={styles.highlight}>
      <strong className={styles.title}>{title}</strong>
      <small>{subtitle}</small>
    </div>
  );
}
