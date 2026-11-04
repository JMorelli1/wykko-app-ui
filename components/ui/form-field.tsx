import type { ComponentProps } from "react";
import styles from "./form-field.module.css";

type FormFieldProps = ComponentProps<"input"> & {
  id: string;
  label: string;
  error?: string;
  required?: boolean;
};

export function FormField({
  id,
  label,
  error,
  required = false,
  ...props
}: FormFieldProps) {
  return (
    <div className={styles.field}>
      <div className={styles.labelRow}>
        <label htmlFor={id}>{label}</label>

        {required && (
          <span className={styles.required} aria-hidden="true">
            *
          </span>
        )}
      </div>

      <input
        {...props}
        id={id}
        required={required}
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