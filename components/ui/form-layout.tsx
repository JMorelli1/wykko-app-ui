import type { ComponentProps } from "react";
import styles from "./form-layout.module.css";

export function FormLayout({ className, ...props }: ComponentProps<"form">) {
  return (
    <form
      {...props}
      className={[styles.form, className].filter(Boolean).join(" ")}
    />
  );
}

export function FormGroup({ children }: ComponentProps<"div">) {
  return <div className={styles.group}>{children}</div>;
}

export function FormHint(props: ComponentProps<"p">) {
  return <p {...props} className={styles.hint} />;
}
