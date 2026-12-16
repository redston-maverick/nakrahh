"use client";

import { useState } from "react";
import { Sheet } from "@/components/ui/Sheet";
import { BusyLabel } from "@/components/ui/Loader";
import { describeLook } from "@/lib/try-on/summary.ts";
import type { Scene } from "@/lib/try-on/types.ts";
import { HandCanvas } from "./HandCanvas";
import { TrayPanel } from "./TrayPanel";
import styles from "./ResultStage.module.css";

interface Props {
  scene: Scene;
  saving: boolean;
  savedNote: string | null;
  onSave: () => void;
  onEdit: () => void;
}

/**
 * The finished thing.
 *
 * The picture, one line saying what it is in plain words, and the two things
 * anyone actually wants: keep it, or show it to the person about to paint it.
 * No settings are repeated back, because nobody reads their own choices twice.
 */
export function ResultStage({ scene, saving, savedNote, onSave, onEdit }: Props) {
  const [showing, setShowing] = useState(false);
  const summary = describeLook(scene.nails);

  return (
    <div className={styles.screen}>
      <HandCanvas scene={scene} mode="view" selected={null} />

      <TrayPanel>
        <div className={styles.summary}>
          <p className={`serif ${styles.headline}`}>{summary.headline}</p>
          <p className={styles.accent}>
            {summary.shape}
            {summary.accent ? ` · ${summary.accent}` : ""}
          </p>
        </div>

        <button
          type="button"
          className={`btn btn-primary ${styles.save}`}
          onClick={onSave}
          disabled={saving}
        >
          <BusyLabel busy={saving}>Save image</BusyLabel>
        </button>

        <div className={styles.more}>
          <button type="button" className={`btn ${styles.edit}`} onClick={onEdit}>
            Edit
          </button>
          <button type="button" className={`btn ${styles.show}`} onClick={() => setShowing(true)}>
            Show technician
          </button>
        </div>

        {savedNote && <p className={styles.note}>{savedNote}</p>}
      </TrayPanel>

      <Sheet open={showing} onClose={() => setShowing(false)} title="Your nails">
        <div className={styles.showcase}>
          <HandCanvas scene={scene} mode="view" selected={null} />
        </div>
      </Sheet>
    </div>
  );
}
