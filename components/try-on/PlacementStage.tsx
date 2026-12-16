"use client";

import { MAX_SIZE, MIN_SIZE, sizeFactorOf } from "@/lib/try-on/geometry.ts";
import type { StartingPoints } from "@/lib/try-on/nail-state.ts";
import { NAIL_LABELS, type NailGeometry, type NailId, type Scene } from "@/lib/try-on/types.ts";
import { BackButton } from "./BackButton";
import { HandCanvas } from "./HandCanvas";
import { TrayPanel } from "./TrayPanel";
import styles from "./PlacementStage.module.css";

/** What the hand detector has concluded about this photo. */
export type DetectionState = "finding" | "found" | "no-hand" | "unavailable";

interface Props {
  scene: Scene;
  start: StartingPoints;
  selected: NailId | null;
  notice: string | null;
  detection: DetectionState;
  /** The customer has said they will place the nails themselves. */
  manual: boolean;
  onPlaceManually: () => void;
  onSelect: (id: NailId | null) => void;
  onGeometryChange: (id: NailId, geometry: NailGeometry) => void;
  onTouched: () => void;
  onSize: (factor: number) => void;
  onTurn: (degrees: number) => void;
  onReset: () => void;
  onDone: () => void;
  onBack: () => void;
  onRetake: () => void;
}

/** How far one tap of the turn buttons moves a nail. */
const TURN_STEP = 6;

/**
 * Checking where the nails are.
 *
 * Nails are only ever put on a photo for a reason: because a hand was found in
 * it, because the detector could not run and we genuinely do not know, or
 * because the customer has asked to place them by hand. When the detector looks
 * and sees no hand, this says so and offers another photo — putting five nails
 * on a picture of something else is worse than admitting we cannot help.
 *
 * Even then it never traps anyone: "Place them myself" is always right there.
 *
 * There is one gesture — drag a nail to move it — plus a slider for size and two
 * buttons to turn. Pulling at the corners of a nail thirty pixels across was
 * miserable on a phone, so nothing here asks for that kind of aim. Shape and
 * length are choices about the manicure, so they sit with the colours.
 */
export function PlacementStage({
  scene,
  start,
  selected,
  notice,
  detection,
  manual,
  onPlaceManually,
  onSelect,
  onGeometryChange,
  onTouched,
  onSize,
  onTurn,
  onReset,
  onDone,
  onBack,
  onRetake,
}: Props) {
  // With nothing chosen the controls speak for all five, so the middle nail
  // stands in for the set.
  const shown = selected ?? "middle";
  const size = sizeFactorOf(scene.nails[shown].geometry, start[shown]);

  const showNails = manual || detection === "found" || detection === "unavailable";
  const askingForAnotherPhoto = detection === "no-hand" && !manual;

  // "unavailable" means the detector never ran, so these nails are the untouched
  // starting positions rather than anything found in the photo. Saying "drag a
  // nail to move it" there made a fixed guess look like a bad answer, and there
  // was no way to tell the two apart from the screen.
  const status = selected
    ? `${NAIL_LABELS[selected]} nail`
    : detection === "finding"
      ? "Finding your nails…"
      : detection === "unavailable"
        ? "Couldn't find your nails — drag each one onto a nail"
        : (notice ?? "Drag a nail to move it");

  return (
    <div className={styles.screen}>
      <BackButton onClick={onBack} label="Take a different photo" />
      <HandCanvas
        scene={scene}
        mode={showNails ? "place" : "photo"}
        selected={selected}
        onSelect={onSelect}
        onGeometryChange={onGeometryChange}
        onTouched={onTouched}
      />

      <TrayPanel>
        {askingForAnotherPhoto ? (
          <>
            <div className={styles.problem}>
              <p className={`serif ${styles.problemTitle}`}>No hand in this photo</p>
              <p className={styles.problemHint}>
                Hold one hand up with your nails facing the camera.
              </p>
            </div>
            <button type="button" className={`btn btn-primary ${styles.done}`} onClick={onRetake}>
              Take another photo
            </button>
            <button type="button" className={`btn ${styles.manual}`} onClick={onPlaceManually}>
              Place the nails myself
            </button>
          </>
        ) : (
          <>
            <div className={styles.status}>
              <p className={styles.statusText}>{status}</p>
              {showNails && (
                <button type="button" className={styles.reset} onClick={onReset}>
                  {selected ? "Reset nail" : "Reset all"}
                </button>
              )}
            </div>

            {showNails && (
              <div className={styles.sizeRow}>
                <label className={styles.sizeLabel} htmlFor="nail-size">
                  Size
                </label>
                <input
                  id="nail-size"
                  type="range"
                  className={styles.slider}
                  min={MIN_SIZE}
                  max={MAX_SIZE}
                  step={0.01}
                  value={size}
                  onChange={(event) => onSize(Number(event.target.value))}
                />
                <span className={styles.turns}>
                  <button
                    type="button"
                    className={styles.turn}
                    onClick={() => onTurn(-TURN_STEP)}
                    aria-label="Turn left"
                  >
                    <TurnIcon />
                  </button>
                  <button
                    type="button"
                    className={styles.turn}
                    onClick={() => onTurn(TURN_STEP)}
                    aria-label="Turn right"
                  >
                    <TurnIcon flipped />
                  </button>
                </span>
              </div>
            )}

            {showNails ? (
              <button type="button" className={`btn btn-primary ${styles.done}`} onClick={onDone}>
                Looks good
              </button>
            ) : (
              <button type="button" className={`btn ${styles.manual}`} onClick={onPlaceManually}>
                Place the nails myself
              </button>
            )}
          </>
        )}
      </TrayPanel>
    </div>
  );
}

function TurnIcon({ flipped = false }: { flipped?: boolean }) {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      style={flipped ? { transform: "scaleX(-1)" } : undefined}
    >
      <path d="M3 12a9 9 0 1 0 3-6.7" />
      <path d="M3 4v5h5" />
    </svg>
  );
}
