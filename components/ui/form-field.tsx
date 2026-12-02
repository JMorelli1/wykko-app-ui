import type { ComponentProps } from "react";
import feedback from "./field-feedback.module.css";
import styles from "./form-field.module.css";
import { Input } from "./input";

type FormFieldProps = ComponentProps<"input"> & {
  id: string;
  label: string;
  error?: string;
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

      <Input
        {...props}
        id={id}
        required={required}
        aria-invalid={Boolean(error) || props["aria-invalid"]}
        aria-describedby={error ? `${id}-error` : props["aria-describedby"]}
      />

      {error && (
        <p id={`${id}-error`} className={feedback.error}>
          {error}
        </p>
      )}
    </div>
  );
}
