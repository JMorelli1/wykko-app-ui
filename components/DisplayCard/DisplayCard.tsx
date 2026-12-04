import { Badge } from "@/components/ui/badge";
import { useId } from "react";
import styles from "./DisplayCard.module.css";
import type { DisplayCardProps } from "./DisplayCard.types";

export type { DisplayCardProps } from "./DisplayCard.types";

export function DisplayCard({
  title,
  headingLevel = 2,
  badge,
  fields,
  actions,
}: DisplayCardProps) {
  const headingId = useId();
  const Heading = `h${headingLevel}` as const;

  return (
    <article className={styles.card} aria-labelledby={headingId}>
      <header className={styles.header}>
        <div className={styles.spacing} />
        <Heading className={styles.title} id={headingId}>
          {title}
        </Heading>
        {badge && (
          <Badge className={styles.badge} variant={badge.variant}>
            {badge.label}
          </Badge>
        )}
      </header>
      {fields && fields.length > 0 && (
        <dl className={styles.fields}>
          {fields.map(({ id, label, value }) => (
            <div className={styles.field} key={id}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      )}
      {actions ? <div className={styles.actions}>{actions}</div> : null}
    </article>
  );
}
