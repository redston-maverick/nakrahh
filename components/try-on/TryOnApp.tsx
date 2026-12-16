"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ConfirmSheet } from "@/components/ui/ConfirmSheet";
import { PhotoError, disposePhoto, loadPhoto } from "@/lib/try-on/image.ts";
import { findNails, releaseDetector } from "@/lib/try-on/hand-detection.ts";
import { saveLook } from "@/lib/try-on/export.ts";
import {
  applyToAll,
  defaultNails,
  defaultStartingPoints,
  placeAll,
  lengthNails,
  restoreNails,
  setStyle,
  shapeNails,
  sizeNails,
  turnNails,
  updateGeometry,
  type StartingPoints,
} from "@/lib/try-on/nail-state.ts";
import type { DetectionState } from "./PlacementStage";
import type {
  NailGeometry,
  NailId,
  NailLengthId,
  NailShapeId,
  NailStyle,
  Nails,
  Stage,
  WorkingImage,
} from "@/lib/try-on/types.ts";
import { CaptureStage } from "./CaptureStage";
import { PlacementStage } from "./PlacementStage";
import { ResultStage } from "./ResultStage";
import { TryOnStage } from "./TryOnStage";

/** Below this the hand is a small thing in a big frame and detail is lost. */
const CLOSE_ENOUGH = 0.25;

/**
 * The whole customer try-on, start to finish.
 *
 * The four steps are held in memory rather than in the address bar, so the photo
 * survives moving between them and nothing ever reloads. Refreshing the page
 * loses the photo, which is exactly right: it was never stored anywhere, and
 * closing the tab is all it takes to be rid of it.
 */
export function TryOnApp() {
  const [stage, setStage] = useState<Stage>("capture");
  const [photo, setPhoto] = useState<WorkingImage | null>(null);
  const [nails, setNails] = useState<Nails | null>(null);
  /** Where the nails were put to begin with. Sizing and Reset both work from it. */
  const [start, setStart] = useState<StartingPoints | null>(null);
  const [selected, setSelected] = useState<NailId | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [captureError, setCaptureError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedNote, setSavedNote] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  /** What the hand detector has concluded so far. It is allowed to fail. */
  const [detection, setDetection] = useState<DetectionState>("finding");
  /** True once the customer has said they will place the nails themselves. */
  const [manual, setManual] = useState(false);

  /** Once a finger has moved a nail, the detector must not move it back. */
  const touched = useRef(false);
  /** Mirrors the photo so it can be freed, and so a slow detector result can
   *  tell whether it is still talking about the photo on screen. Written only
   *  where the photo itself is set. */
  const currentPhoto = useRef<WorkingImage | null>(null);

  useEffect(() => {
    return () => {
      if (currentPhoto.current) disposePhoto(currentPhoto.current);
      releaseDetector();
    };
  }, []);

  const handlePhoto = useCallback(async (file: File) => {
    setBusy(true);
    setCaptureError(null);
    try {
      const { image, blurry } = await loadPhoto(file);
      if (currentPhoto.current) disposePhoto(currentPhoto.current);
      currentPhoto.current = image;

      setPhoto(image);
      setNails(defaultNails(image.width, image.height));
      setStart(defaultStartingPoints(image.width, image.height));
      setSelected(null);
      touched.current = false;
      setNotice(blurry ? "This photo looks a little soft — you can still place the nails." : null);
      setDetection("finding");
      setManual(false);
      setStage("placement");

      // Deliberately not awaited, and nothing on screen waits for it.
      void findNails(image).then((result) => {
        if (currentPhoto.current !== image) return;
        setDetection(result.kind);
        if (touched.current || result.kind !== "found") return;

        setNails((current) => (current ? placeAll(current, result.hand.nails) : current));
        // Sizing and Reset now work from what was found, so putting a nail back
        // returns it to the detected spot rather than throwing that away.
        setStart(result.hand.nails);
        if (result.hand.coverage < CLOSE_ENOUGH) {
          setNotice("Next time hold your hand a little closer.");
        }
      });
    } catch (error) {
      setCaptureError(
        error instanceof PhotoError ? error.message : "That photo could not be opened.",
      );
    } finally {
      setBusy(false);
    }
  }, []);

  const handleGeometry = useCallback((id: NailId, geometry: NailGeometry) => {
    setNails((current) => (current ? updateGeometry(current, id, geometry) : current));
  }, []);

  const handleStyle = useCallback(
    (patch: Partial<NailStyle>) => {
      setNails((current) => (current ? setStyle(current, selected, patch) : current));
    },
    [selected],
  );

  const handleApplyToAll = useCallback(() => {
    if (!selected) return;
    setNails((current) => (current ? applyToAll(current, selected) : current));
    // They have said "make them all this", so go back to working on all five.
    setSelected(null);
  }, [selected]);

  const handleSize = useCallback(
    (factor: number) => {
      setNails((current) => (current && start ? sizeNails(current, start, selected, factor) : current));
    },
    [selected, start],
  );

  const handleShape = useCallback(
    (shape: NailShapeId) => {
      setNails((current) => (current ? shapeNails(current, selected, shape) : current));
    },
    [selected],
  );

  const handleLength = useCallback(
    (length: NailLengthId) => {
      setNails((current) => (current ? lengthNails(current, selected, length) : current));
    },
    [selected],
  );

  const handleTurn = useCallback(
    (degrees: number) => {
      setNails((current) => (current ? turnNails(current, selected, degrees) : current));
    },
    [selected],
  );

  const handleReset = useCallback(() => {
    if (!start) return;
    if (selected) {
      setNails((current) => (current ? restoreNails(current, start, selected) : current));
      return;
    }
    setConfirmReset(true);
  }, [selected, start]);

  const confirmResetAll = useCallback(() => {
    setConfirmReset(false);
    if (!start) return;
    setNails((current) => (current ? restoreNails(current, start, null) : current));
    setSelected(null);
  }, [start]);

  const scene = useMemo(
    () => (photo && nails ? { image: photo, nails } : null),
    [photo, nails],
  );

  const handleSave = useCallback(async () => {
    if (!scene) return;
    setSaving(true);
    setSavedNote(null);
    try {
      const how = await saveLook(scene);
      // A share sheet already showed the customer what happened; saying it again
      // would just be noise.
      setSavedNote(how === "downloaded" ? "Saved to your downloads." : null);
    } catch {
      setSavedNote("That did not save. Have another go.");
    } finally {
      setSaving(false);
    }
  }, [scene]);

  if (stage === "capture" || !scene || !start) {
    return <CaptureStage onPhoto={handlePhoto} busy={busy} error={captureError} />;
  }

  if (stage === "placement") {
    return (
      <>
        <PlacementStage
          scene={scene}
          start={start}
          selected={selected}
          notice={notice}
          detection={detection}
          manual={manual}
          onPlaceManually={() => setManual(true)}
          onSelect={setSelected}
          onGeometryChange={handleGeometry}
          onTouched={() => {
            touched.current = true;
          }}
          onSize={handleSize}
          onTurn={handleTurn}
          onReset={handleReset}
          onDone={() => {
            setSelected(null);
            setStage("tryOn");
          }}
          onBack={() => {
            setStage("capture");
            setNotice(null);
          }}
          onRetake={() => {
            setStage("capture");
            setNotice(null);
            setCaptureError(null);
          }}
        />
        <ConfirmSheet
          open={confirmReset}
          title="Put all five nails back?"
          detail="Where you have moved them will be forgotten. Your colours stay."
          confirmLabel="Reset all"
          onConfirm={confirmResetAll}
          onClose={() => setConfirmReset(false)}
        />
      </>
    );
  }

  if (stage === "tryOn") {
    return (
      <TryOnStage
        scene={scene}
        selected={selected}
        onSelect={setSelected}
        onStyle={handleStyle}
        onLook={handleStyle}
        onShape={handleShape}
        onLength={handleLength}
        onApplyToAll={handleApplyToAll}
        onDone={() => {
          setSelected(null);
          setSavedNote(null);
          setStage("result");
        }}
        onBack={() => setStage("placement")}
      />
    );
  }

  return (
    <ResultStage
      scene={scene}
      saving={saving}
      savedNote={savedNote}
      onSave={handleSave}
      onEdit={() => setStage("tryOn")}
    />
  );
}
