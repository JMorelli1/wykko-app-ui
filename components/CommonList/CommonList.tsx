import { clsx } from "cn";
import { EditIcon, XIcon } from "lucide-react";
import { useId } from "react";
import { Button } from "../ui/button";
import styles from "./CommonList.module.css";
import { CommonListItemProps, CommonListProps } from "./CommonList.types";

export function CommonList({ children, ...props }: CommonListProps) {
  return (
    <ul className={styles.commonList} {...props}>
      {children}
    </ul>
  );
}

export function CommonListItem({
  avatar,
  title,
  subtitle,
  onRemove,
  onEdit,
  ...props
}: CommonListItemProps) {
  const id = useId();
  return (
    <li className={clsx(styles.item, props.className)} {...props}>
      {avatar && <div className={styles.avatarFrame}>{avatar}</div>}
      <div className={styles.textBlock}>
        <h1>{title}</h1>
        <h2>{subtitle}</h2>
      </div>
      <div className={styles.buttonBlock}>
        {onEdit && (
          <Button
            className={styles.button}
            type="button"
            variant="outline"
            aria-label={`common-list-edit-${id}`}
            onClick={onEdit}
          >
            <EditIcon />
          </Button>
        )}
        {onRemove && (
          <Button
            className={styles.button}
            type="button"
            variant="destructive"
            aria-label={`common-list-delete-${id}`}
            onClick={onRemove}
          >
            <XIcon />
          </Button>
        )}
      </div>
    </li>
  );
}
