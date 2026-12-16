import styles from "./Loader.module.css";

/** A thin ring with a short green arc that sweeps around. Inherits `currentColor` for the arc when `tone="inherit"`. */
export function Spinner({
  size = 20,
  tone = "green",
}: {
  size?: number;
  tone?: "green" | "inherit";
}) {
  return (
    <svg
      className={`${styles.spinner} ${tone === "inherit" ? styles.inherit : ""}`}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <circle
        className={styles.track}
        cx="12"
        cy="12"
        r="9.5"
        strokeWidth="2.5"
      />
      <circle
        className={styles.arc}
        cx="12"
        cy="12"
        r="9.5"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

/**
 * Button content that keeps its size while working: the label fades out and a
 * spinner takes its place, so the button never changes words or width.
 */
export function BusyLabel({
  busy,
  children,
}: {
  busy: boolean;
  children: React.ReactNode;
}) {
  return (
    <span className={styles.busy} aria-busy={busy}>
      <span className={busy ? styles.busyHidden : undefined}>{children}</span>
      {busy && (
        <span className={styles.busySpinner}>
          <Spinner size={20} tone="inherit" />
        </span>
      )}
    </span>
  );
}
