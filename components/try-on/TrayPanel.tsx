import styles from "./TrayPanel.module.css";

/**
 * The controls that sit under the photo.
 *
 * The shared Dock fades out to the app's cream background, which looks wrong
 * laid over a photograph, so these screens get a solid panel instead. Everything
 * else about it matches: the same width, the same padding, the same care about
 * the strip at the bottom of the screen a phone reserves for itself.
 */
export function TrayPanel({ children }: { children: React.ReactNode }) {
  return (
    <div className={styles.tray}>
      <div className={styles.inner}>{children}</div>
    </div>
  );
}
