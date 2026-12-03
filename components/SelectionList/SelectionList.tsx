"use client";

import { useId, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Input } from "@/components/ui/input";
import feedback from "@/components/ui/field-feedback.module.css";
import styles from "./SelectionList.module.css";

type SelectionId = string | number;

export type SelectionOption<Id extends SelectionId> = {
  id: Id;
  label: string;
  detail?: string;
};

export type SelectionListProps<Id extends SelectionId> = {
  name?: string;
  label: string;
  options: readonly SelectionOption<Id>[];
  searchLabel?: string;
  disabled?: boolean;
  error?: string;
} & (
  | { mode: "single"; value: Id | null; onChange: (value: Id | null) => void }
  | { mode: "multiple"; value: readonly Id[]; onChange: (value: Id[]) => void }
);

export function SelectionList<Id extends SelectionId>(
  props: SelectionListProps<Id>,
) {
  const { label, name, options, searchLabel, disabled, error } = props;
  const id = useId();
  const [search, setSearch] = useState("");
  const term = search.trim().toLowerCase();
  const visible = searchLabel
    ? options.filter(({ label, detail }) =>
        [label, detail].some((text) => text?.toLowerCase().includes(term)),
      )
    : options;
  const selected = new Set(
    props.mode === "multiple"
      ? props.value
      : props.value === null
        ? []
        : [props.value],
  );

  return (
    <fieldset
      className={styles.group}
      disabled={disabled}
      aria-describedby={error ? `${id}-error` : undefined}
    >
      <legend>{label}</legend>
      {searchLabel && (
        <Input
          type="search"
          aria-label={searchLabel}
          placeholder={searchLabel}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.nativeEvent.isComposing)
              event.preventDefault();
          }}
        />
      )}
      {props.mode === "multiple" && (
        <p className={styles.count} role="status">
          {options.filter((option) => selected.has(option.id)).length} selected
        </p>
      )}
      {visible.length > 0 ? (
        <ul className={styles.list} role="list">
          {visible.map((option) => (
            <li
              key={`${typeof option.id}:${option.id}`}
              className={styles.item}
            >
              <label className={styles.row}>
                <input
                  type={props.mode === "single" ? "radio" : "checkbox"}
                  name={name ?? id}
                  value={option.id}
                  checked={selected.has(option.id)}
                  aria-invalid={error ? true : undefined}
                  aria-describedby={error ? `${id}-error` : undefined}
                  onChange={(event) => {
                    if (props.mode === "single") props.onChange(option.id);
                    else
                      props.onChange(
                        event.target.checked
                          ? [...props.value, option.id]
                          : props.value.filter((value) => value !== option.id),
                      );
                  }}
                />
                <span className={styles.text}>
                  <span>{option.label}</span>
                  {option.detail && <small>{option.detail}</small>}
                </span>
              </label>
            </li>
          ))}
        </ul>
      ) : (
        <Alert
          tone="empty"
          message={
            options.length
              ? "No options match your search."
              : "No options available."
          }
        />
      )}
      {error && (
        <p className={feedback.error} id={`${id}-error`} role="alert">
          {error}
        </p>
      )}
    </fieldset>
  );
}
