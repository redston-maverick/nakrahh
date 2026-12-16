"use client";

import { useEffect, useRef } from "react";
import { warmDetector } from "@/lib/try-on/hand-detection.ts";
import { Dock } from "@/components/ui/Dock";
import { BusyLabel } from "@/components/ui/Loader";
import { NailIcon } from "@/components/ui/NailIcon";
import { HandGuide } from "./HandGuide";
import styles from "./CaptureStage.module.css";

interface Props {
  onPhoto: (file: File) => void;
  busy: boolean;
  error: string | null;
}

/**
 * The opening screen. One sentence, one picture, two buttons.
 *
 * "Take photo" opens the phone's own camera, so there is no permission prompt to
 * argue with and no in-page camera to go wrong. "Upload photo" sits right next
 * to it, which means a refused camera is never a dead end — there is nothing to
 * recover from, the other way was always there.
 */
export function CaptureStage({ onPhoto, busy, error }: Props) {
  const cameraRef = useRef<HTMLInputElement>(null);
  const libraryRef = useRef<HTMLInputElement>(null);

  // Start fetching the nail finder now, while they are still taking the photo.
  useEffect(() => {
    warmDetector();
  }, []);

  const pick = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    // Cleared so picking the same photo twice in a row still counts as a change.
    event.target.value = "";
    if (file) onPhoto(file);
  };

  return (
    <div className={styles.screen}>
      <div className={styles.middle}>
        <NailIcon size={40} />
        <h1 className={`serif ${styles.title}`}>See this look on your hand</h1>
        <HandGuide />
        <p className={styles.hint}>Keep fingers slightly apart and nails visible.</p>
        {error && <p className={`error ${styles.error}`}>{error}</p>}
      </div>

      <Dock>
        <div className={styles.actions}>
          <button
            type="button"
            className={`btn btn-primary ${styles.primary}`}
            onClick={() => cameraRef.current?.click()}
            disabled={busy}
          >
            <BusyLabel busy={busy}>Take photo</BusyLabel>
          </button>
          <button
            type="button"
            className={`btn btn-quiet ${styles.secondary}`}
            onClick={() => libraryRef.current?.click()}
            disabled={busy}
          >
            Upload photo
          </button>
          <p className={styles.privacy}>Your photo stays on your phone.</p>
        </div>
      </Dock>

      <input
        ref={cameraRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="visually-hidden"
        onChange={pick}
      />
      <input
        ref={libraryRef}
        type="file"
        accept="image/*"
        className="visually-hidden"
        onChange={pick}
      />
    </div>
  );
}
