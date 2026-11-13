import type { ComponentProps } from "react";
import styles from "./form-field.module.css";

type FormFieldProps = ComponentProps<"input"> & {
  id: string;
  label: string;
  error?: string;
};

export function FormField({ id, label, error, ...props }: FormFieldProps) {
  return (
    <div className={styles.field}>
      <label htmlFor={id}>{label}</label>
      <input
        {...props}
        id={id}
        className={styles.input}
        aria-invalid={Boolean(error) || props["aria-invalid"]}
        aria-describedby={error ? `${id}-error` : props["aria-describedby"]}
      />
      {error && (
        <p id={`${id}-error`} className={styles.error}>
          {error}
        </p>
      )}
    </div>
  );
}
