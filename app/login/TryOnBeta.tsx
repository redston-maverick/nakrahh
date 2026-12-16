"use client";

import { useState } from "react";
import { Sheet } from "@/components/ui/Sheet";
import styles from "./TryOnBeta.module.css";

/**
 * Quiet way into the customer nail try-on, kept on the sign-in screen while the
 * feature is still being tested. The sheet says it is a beta before anyone opens
 * it, and the try-on itself opens in its own tab so a client holding the phone
 * cannot press back into the salon's scheduler.
 */
export function TryOnBeta() {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button type="button" className={styles.link} onClick={() => setOpen(true)}>
        Nail try-on
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Nail try-on">
        <div className={styles.body}>
          <span className={styles.tag}>Beta</span>
          <p className={styles.text}>
            Take a photo of a client&apos;s hand, pick a shade and see it on
            their own nails. Opens in a new tab.
          </p>
          <p className={styles.note}>
            Still being tested. It needs a well-lit photo and does not work on
            every phone yet.
          </p>
          <a
            className={`btn btn-primary ${styles.open}`}
            href="/try-on"
            target="_blank"
            rel="noopener"
            onClick={() => setOpen(false)}
          >
            Open try-on
          </a>
        </div>
      </Sheet>
    </>
  );
}
