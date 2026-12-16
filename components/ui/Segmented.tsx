"use client";

import styles from "./Segmented.module.css";

interface Option<T extends string> {
  value: T;
  label: string;
}

interface Props<T extends string> {
  label: string;
  value: T;
  options: readonly Option<T>[];
  onChange: (value: T) => void;
  size?: "sm" | "md";
  disabled?: boolean;
}

/** A pill-shaped segmented control. */
export function Segmented<T extends string>({ label, value, options, onChange, size = "md", disabled = false }: Props<T>) {
  return (
    <div className={`${styles.group} ${size === "sm" ? styles.sm : ""}`} role="group" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          className={styles.segment}
          aria-pressed={option.value === value}
          disabled={disabled}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
