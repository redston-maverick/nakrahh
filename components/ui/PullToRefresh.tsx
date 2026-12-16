"use client";

import { useEffect, useRef, useState } from "react";
import { Spinner } from "./Loader";
import styles from "./PullToRefresh.module.css";

interface Props {
  onRefresh: () => void;
  /** True while the fresh data is still loading. */
  busy: boolean;
  children: React.ReactNode;
}

type Phase = "idle" | "pulling" | "ready" | "refreshing";

/** Needs a deliberate pull: about 150px of finger travel, starting from the very top of the page. */
const THRESHOLD = 75;
const DAMPING = 0.5;
const MIN_SPIN_MS = 700;

/** Pull down from the top of the page to reload. Wraps a whole screen. */
export function PullToRefresh({ onRefresh, busy, children }: Props) {
  const [pull, setPull] = useState(0);
  const [phase, setPhase] = useState<Phase>("idle");
  const phaseRef = useRef<Phase>("idle");
  const startY = useRef<number | null>(null);
  const startedAt = useRef(0);

  const setPhaseBoth = (next: Phase) => {
    phaseRef.current = next;
    setPhase(next);
  };

  useEffect(() => {
    function onStart(event: TouchEvent) {
      startY.current = window.scrollY <= 0 && phaseRef.current !== "refreshing" ? event.touches[0].clientY : null;
    }
    function onMove(event: TouchEvent) {
      if (startY.current === null) return;
      const travel = event.touches[0].clientY - startY.current;
      if (travel <= 0 || window.scrollY > 0) {
        setPull(0);
        if (phaseRef.current !== "refreshing") setPhaseBoth("idle");
        return;
      }
      const distance = Math.min(THRESHOLD * 1.5, travel * DAMPING);
      setPull(distance);
      setPhaseBoth(distance >= THRESHOLD ? "ready" : "pulling");
    }
    function onEnd() {
      if (startY.current === null) return;
      startY.current = null;
      if (phaseRef.current === "ready") {
        setPhaseBoth("refreshing");
        setPull(THRESHOLD);
        startedAt.current = Date.now();
        onRefresh();
      } else if (phaseRef.current !== "refreshing") {
        setPhaseBoth("idle");
        setPull(0);
      }
    }
    document.addEventListener("touchstart", onStart, { passive: true });
    document.addEventListener("touchmove", onMove, { passive: true });
    document.addEventListener("touchend", onEnd);
    document.addEventListener("touchcancel", onEnd);
    return () => {
      document.removeEventListener("touchstart", onStart);
      document.removeEventListener("touchmove", onMove);
      document.removeEventListener("touchend", onEnd);
      document.removeEventListener("touchcancel", onEnd);
    };
  }, [onRefresh]);

  // Finish once the data is back, but never flash the spinner for less than a moment.
  useEffect(() => {
    if (phase !== "refreshing" || busy) return;
    const remaining = Math.max(0, MIN_SPIN_MS - (Date.now() - startedAt.current));
    const timer = window.setTimeout(() => {
      setPhaseBoth("idle");
      setPull(0);
    }, remaining);
    return () => window.clearTimeout(timer);
  }, [phase, busy]);

  const visible = phase === "refreshing" || pull > 14;

  return (
    <>
      <div
        className={`${styles.indicator} ${visible ? styles.visible : ""}`}
        style={{ transform: `translate(-50%, ${visible ? Math.max(pull, phase === "refreshing" ? THRESHOLD : 0) - 44 : -60}px)` }}
        aria-live="polite"
        role="status"
      >
        {phase === "refreshing" ? (
          <Spinner size={18} />
        ) : phase === "ready" ? (
          "Release to refresh"
        ) : (
          "Pull to refresh"
        )}
      </div>
      {children}
    </>
  );
}
