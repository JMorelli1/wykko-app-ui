import type { ReactNode } from "react";
import styles from "./PageContentHeader.module.css";

type PageContentHeaderProps = {
  eyebrow?: string;
  title: string;
  titleId?: string;
  description?: ReactNode;
  actions?: ReactNode;
};

export function PageContentHeader({
  eyebrow,
  title,
  titleId,
  description,
  actions,
}: PageContentHeaderProps) {
  return (
    <div className={styles.header}>
      <div className={styles.titleBlock}>
        {eyebrow && <span className={styles.eyebrow}>{eyebrow}</span>}
        <h1 id={titleId} className={styles.title}>
          {title}
        </h1>
        {description && <p className={styles.description}>{description}</p>}
      </div>
      {actions != null && typeof actions !== "boolean" && (
        <div className={styles.actions}>{actions}</div>
      )}
    </div>
  );
}
