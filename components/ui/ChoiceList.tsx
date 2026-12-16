"use client";

import styles from "./ChoiceList.module.css";

interface Option<T extends string> {
  value: T;
  label: string;
}

interface Props<T extends string> {
  label: string;
  value: T;
  options: readonly Option<T>[];
  onChange: (value: T) => void;
}

/** A titled group of radio rows inside a bordered card. One tap picks; the choice applies at once. */
export function ChoiceList<T extends string>({
  label,
  value,
  options,
  onChange,
}: Props<T>) {
  return (
    <div className={styles.group}>
      <h3 className={styles.title}>{label}</h3>
      <div className={styles.list} role="radiogroup" aria-label={label}>
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={option.value === value}
            className={styles.row}
            onClick={() => onChange(option.value)}
          >
            <span className={styles.radio} aria-hidden="true" />
            <span className={styles.label}>{option.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
