import type { ReactNode } from "react";
import styles from "./PageContentHeader.module.css";

type PageContentHeaderProps = {
  eyebrow?: string;
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
};

export function PageContentHeader({
  eyebrow,
  title,
  description,
  actions,
}: PageContentHeaderProps) {
  return (
    <div className={styles.heading}>
      <div className={styles.titleBlock}>
        {eyebrow && <span className={styles.eyebrow}>{eyebrow}</span>}
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      <div className={styles.actions}>{actions}</div>
    </div>
  );
}
