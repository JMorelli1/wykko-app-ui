import type { ReactNode } from "react";
import styles from "./PageContentHeader.module.css";

type PageContentHeaderProps = {
  eyebrow?: string;
  title: string;
  titleId?: string;
  description?: ReactNode;
  extraActions?: ReactNode;
  actionBar?: ReactNode;
};

export function PageContentHeader({
  eyebrow,
  title,
  titleId,
  description,
  extraActions,
  actionBar,
}: PageContentHeaderProps) {
  return (
    <div className={styles.pageContentHeader}>
      <div className={styles.header}>
        <div className={styles.titleBlock}>
          {eyebrow && <span className={styles.eyebrow}>{eyebrow}</span>}
          <h1 id={titleId} className={styles.title}>
            {title}
          </h1>
          {description && <p className={styles.description}>{description}</p>}
        </div>
        {extraActions != null && typeof extraActions !== "boolean" && (
          <div className={styles.actions}>{extraActions}</div>
        )}
      </div>
      {actionBar && <div className={styles.actionBar}>{actionBar}</div>}
    </div>
  );
}
