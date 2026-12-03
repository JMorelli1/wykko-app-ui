import { Button } from "@/components/ui/button";
import { clsx } from "cn";
import { EditIcon, XIcon } from "lucide-react";
import { Children, useId } from "react";
import styles from "./CommonList.module.css";
import { CommonListItemProps, CommonListProps } from "./CommonList.types";

export function CommonList({
  children,
  totalTitle,
  className,
  ...props
}: CommonListProps) {
  const total = Children.toArray(children).length;
  return (
    <>
      {totalTitle && (
        <p>
          <b>
            {totalTitle}: {total}
          </b>
        </p>
      )}
      <ul {...props} className={clsx(styles.commonList, className)}>
        {children}
      </ul>
    </>
  );
}

export function CommonListItem({
  avatar,
  title,
  subtitle,
  onRemove,
  removeLabel = "Delete",
  removeDisabled,
  onEdit,
  className,
  ...props
}: CommonListItemProps) {
  const id = useId();
  return (
    <li {...props} className={clsx(styles.item, className)}>
      {avatar && <div className={styles.avatarFrame}>{avatar}</div>}
      <div className={styles.textBlock}>
        <h1 id={`${id}-title`}>{title}</h1>
        {subtitle && <h2>{subtitle}</h2>}
      </div>
      <div className={styles.buttonBlock}>
        {onEdit && (
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            aria-labelledby={`${id}-edit ${id}-title`}
            onClick={onEdit}
          >
            <span id={`${id}-edit`} className="sr-only">
              Edit
            </span>
            <EditIcon aria-hidden="true" />
          </Button>
        )}
        {onRemove && (
          <Button
            type="button"
            variant="destructive"
            size="icon-sm"
            disabled={removeDisabled}
            aria-labelledby={`${id}-delete ${id}-title`}
            onClick={onRemove}
          >
            <span id={`${id}-delete`} className="sr-only">
              {removeLabel}
            </span>
            <XIcon aria-hidden="true" />
          </Button>
        )}
      </div>
    </li>
  );
}
