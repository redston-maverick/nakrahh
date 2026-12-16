"use client";

import { BusyLabel } from "./Loader";
import { Sheet } from "./Sheet";
import styles from "./ConfirmSheet.module.css";

interface Props {
  open: boolean;
  title: string;
  /** One line saying what exactly is affected, e.g. "Priya Sharma · Mon 14 Sept · 11:45 AM". */
  detail?: string;
  confirmLabel: string;
  busy?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}

/** A small yes/no sheet for one irreversible action. Keeps the screen behind it untouched. */
export function ConfirmSheet({
  open,
  title,
  detail,
  confirmLabel,
  busy = false,
  onConfirm,
  onClose,
}: Props) {
  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <div className={styles.body}>
        {detail && <p className={styles.detail}>{detail}</p>}
        <div className={styles.actions}>
          <button
            type="button"
            className={`btn ${styles.keep}`}
            onClick={onClose}
            disabled={busy}
          >
            Keep
          </button>
          <button
            type="button"
            className={`btn btn-danger-solid ${styles.confirm}`}
            onClick={onConfirm}
            disabled={busy}
          >
            <BusyLabel busy={busy}>{confirmLabel}</BusyLabel>
          </button>
        </div>
      </div>
    </Sheet>
  );
}
