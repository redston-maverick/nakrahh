"use client";

import { lengthIdOf, shapeIdOf } from "@/lib/try-on/geometry.ts";
import {
  NAIL_LABELS,
  type NailId,
  type NailLengthId,
  type NailShapeId,
  type NailStyle,
  type Scene,
} from "@/lib/try-on/types.ts";
import { BackButton } from "./BackButton";
import { ControlTray } from "./ControlTray";
import { HandCanvas } from "./HandCanvas";
import { TrayPanel } from "./TrayPanel";
import styles from "./TryOnStage.module.css";

interface Props {
  scene: Scene;
  selected: NailId | null;
  onSelect: (id: NailId | null) => void;
  onStyle: (patch: Partial<NailStyle>) => void;
  onLook: (style: NailStyle) => void;
  onShape: (shape: NailShapeId) => void;
  onLength: (length: NailLengthId) => void;
  onApplyToAll: () => void;
  onDone: () => void;
  onBack: () => void;
}

/**
 * Trying colours on.
 *
 * The hand keeps most of the screen. Choices change the picture the instant they
 * are tapped — there is no Apply button, nothing to confirm, and nothing loads,
 * because everything is drawn right here on the phone.
 *
 * Tapping a single nail quietly switches to editing just that one, which is how
 * an accent nail happens without a separate mode to learn.
 */
export function TryOnStage({
  scene,
  selected,
  onSelect,
  onStyle,
  onLook,
  onShape,
  onLength,
  onApplyToAll,
  onDone,
  onBack,
}: Props) {
  const shown = selected ?? "middle";
  const editing = scene.nails[shown].style;
  const geometry = scene.nails[shown].geometry;

  return (
    <div className={styles.screen}>
      <BackButton onClick={onBack} label="Back to placing the nails" />
      <HandCanvas scene={scene} mode="polish" selected={selected} onSelect={onSelect} />

      <TrayPanel>
        {selected && (
          <div className={styles.focus}>
            <span className={styles.focusName}>{NAIL_LABELS[selected]} nail only</span>
            <button type="button" className={styles.applyAll} onClick={onApplyToAll}>
              Apply to all
            </button>
          </div>
        )}

        <ControlTray
          style={editing}
          shape={shapeIdOf(geometry)}
          length={lengthIdOf(geometry)}
          onStyle={onStyle}
          onLook={onLook}
          onShape={onShape}
          onLength={onLength}
        />

        <button type="button" className={`btn btn-primary ${styles.done}`} onClick={onDone}>
          Done
        </button>
      </TrayPanel>
    </div>
  );
}
