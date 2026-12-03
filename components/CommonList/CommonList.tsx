import { clsx } from "cn";
import { EditIcon, XIcon } from "lucide-react";
import { Children, useId } from "react";
import { Button } from "@/components/ui/button";
import styles from "./CommonList.module.css";
import { CommonListItemProps, CommonListProps } from "./CommonList.types";

export function CommonList({
  children,
  totalTitle,
  ...props
}: CommonListProps) {
  const total = Children.toArray(children).length;
  return (
    // <div className={styles.listWindow}>
    <>
      {totalTitle && (
        <p className={styles.count}>
          <b>
            {totalTitle}: {total}
          </b>
        </p>
      )}
      <ul className={styles.commonList} {...props}>
        {children}
      </ul>
      {/* </div> */}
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
  ...props
}: CommonListItemProps) {
  const id = useId();
  return (
    <li className={clsx(styles.item, props.className)} {...props}>
      {avatar && <div className={styles.avatarFrame}>{avatar}</div>}
      <div className={styles.textBlock}>
        <h1 id={`${id}-title`}>{title}</h1>
        <h2>{subtitle}</h2>
      </div>
      <div className={styles.buttonBlock}>
        {onEdit && (
          <Button
            className={styles.button}
            type="button"
            variant="outline"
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
            className={styles.button}
            type="button"
            variant="destructive"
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
