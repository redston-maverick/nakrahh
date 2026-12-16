import styles from "./BackButton.module.css";

/**
 * Goes back one step.
 *
 * The one control that belongs at the top: it is pressed rarely, and putting it
 * anywhere near the thumb would crowd out the things that are pressed often.
 */
export function BackButton({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <button type="button" className={styles.back} onClick={onClick} aria-label={label}>
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M15 18l-6-6 6-6" />
      </svg>
    </button>
  );
}
