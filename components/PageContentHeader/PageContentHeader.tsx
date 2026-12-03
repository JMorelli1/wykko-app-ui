import type { ReactNode, Ref } from "react";
import styles from "./PageContentHeader.module.css";

type PageContentHeaderProps = {
  eyebrow?: string;
  title: string;
  titleId?: string;
  titleRef?: Ref<HTMLHeadingElement>;
  inlineActions?: boolean;
  description?: ReactNode;
  extraActions?: ReactNode;
  actionBar?: ReactNode;
  className?: string;
};

export function PageContentHeader({
  eyebrow,
  title,
  titleId,
  titleRef,
  inlineActions,
  description,
  extraActions,
  actionBar,
  className,
}: PageContentHeaderProps) {
  return (
    <div
      className={
        className
          ? `${styles.pageContentHeader} ${className}`
          : styles.pageContentHeader
      }
    >
      <div
        className={styles.header}
        data-inline-actions={inlineActions || undefined}
      >
        <div className={styles.titleBlock}>
          {eyebrow && <span className={styles.eyebrow}>{eyebrow}</span>}
          <h1
            id={titleId}
            ref={titleRef}
            tabIndex={titleRef ? -1 : undefined}
            className={styles.title}
          >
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
