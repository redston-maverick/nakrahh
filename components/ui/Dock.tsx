import styles from "./Dock.module.css";

/** A fixed row of controls that sits just above the bottom navigation, in thumb reach. */
export function Dock({ children }: { children: React.ReactNode }) {
  return (
    <div className={styles.dock}>
      <div className={styles.inner}>{children}</div>
    </div>
  );
}
