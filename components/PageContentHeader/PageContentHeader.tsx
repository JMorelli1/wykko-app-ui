import type { ReactNode } from "react";
import styles from "./PageContentHeader.module.css";

type PageContentHeaderProps = {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: ReactNode;
};

export function PageContentHeader({
  eyebrow,
  title,
  description,
  actions,
}: PageContentHeaderProps) {
  return (
    <div>
      {eyebrow && <span className={styles.eyebrow}>{eyebrow}</span>}
      <div className={styles.heading}>
        <div>
          <h1>{title}</h1>
          {description && <p>{description}</p>}
        </div>
        {actions}
      </div>
    </div>
  );
}
