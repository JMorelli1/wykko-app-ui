import { Children, type ReactNode } from "react";
import styles from "./DisplayCardGrid.module.css";

export function DisplayCardGrid({ children }: { children: ReactNode }) {
  return (
    <div className={styles.container}>
      <ul className={styles.grid} role="list">
        {Children.map(children, (card) => card != null && <li>{card}</li>)}
      </ul>
    </div>
  );
}
