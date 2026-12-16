import type { Metadata } from "next";
import styles from "./try-on.module.css";

export const metadata: Metadata = {
  title: "Nail Try-On · Nakrahh",
  description: "See a nail look on your own hand before it is painted.",
};

/**
 * The customer's corner of Nakrahh.
 *
 * Deliberately shows nothing from the staff scheduler: no tabs, no sign-in, no
 * hint that the rest of the app exists. A customer should never be shown a door
 * they cannot open. It sits outside the signed-in part of the app, so there is
 * no session to check and nothing to protect.
 */
export default function TryOnLayout({ children }: { children: React.ReactNode }) {
  return <div className={styles.root}>{children}</div>;
}
