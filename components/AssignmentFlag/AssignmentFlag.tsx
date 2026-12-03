import { Badge } from "@/components/ui/badge";
import styles from "./AssignmentFlag.module.css";

export function AssignmentFlag({ name }: { name: string | null }) {
  return (
    <Badge
      className={styles.flag}
      variant={name === null ? "warning" : "success"}
    >
      {name ?? "Assignment required"}
    </Badge>
  );
}
