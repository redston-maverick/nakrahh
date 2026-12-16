"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  createRenderCache,
  disposeRenderCache,
  renderOutlines,
  renderPhoto,
  renderScene,
  type RenderCache,
} from "@/lib/try-on/renderer/index.ts";
import { containsPoint, translate } from "@/lib/try-on/geometry.ts";
import { photoSource } from "@/lib/try-on/image.ts";
import { NAIL_IDS, type NailGeometry, type NailId, type Scene } from "@/lib/try-on/types.ts";
import styles from "./HandCanvas.module.css";

interface Props {
  scene: Scene;
  /** "place" shows the nail outlines, "polish" the finished nails you can tap,
   *  "view" the finished nails with nothing to press, and "photo" just the
   *  photograph, for before we know whether there is a hand in it. */
  mode: "place" | "polish" | "view" | "photo";
  selected: NailId | null;
  onSelect?: (id: NailId | null) => void;
  onGeometryChange?: (id: NailId, geometry: NailGeometry) => void;
  /** Fires the first time a finger moves a nail, so the hand detector knows to
   *  keep its hands off rather than yanking a nail out from under someone. */
  onTouched?: () => void;
}



interface Drag {
  pointerId: number;
  id: NailId;
  lastX: number;
  lastY: number;
  moved: boolean;
}

/** How far in a pinch may go, and the step a double-tap jumps to. */
const MAX_ZOOM = 5;
const TAP_ZOOM = 2.6;

/** How much more detail the canvas holds than the screen strictly needs. */
const ZOOM_DETAIL = 1.9;

/** Where the photo is being looked at: how far in, and shifted how much. */
interface View {
  zoom: number;
  x: number;
  y: number;
}

interface Pinch {
  /** Distance between the two fingers when the pinch started. */
  gap: number;
  /** The view as it was when the pinch started. */
  from: View;
  /** Midpoint between the fingers, in the canvas's own CSS pixels. */
  anchorX: number;
  anchorY: number;
  startX: number;
  startY: number;
}

/**
 * The photograph, with the nails drawn on it.
 *
 * There is exactly one gesture: drag a nail to move it. Size, shape and angle
 * are buttons and a slider in the tray below, because pulling at the edge of a
 * nail thirty pixels across is miserable on a phone.
 *
 * All the drawing happens in the renderer; this only decides how big to draw and
 * turns finger movements into nail movements. During a drag nothing goes through
 * React at all: the nails are changed on a plain object and redrawn on the next
 * frame, and the result is handed back only when the finger lifts. That is what
 * keeps dragging smooth on a phone.
 */
export function HandCanvas({
  scene,
  mode,
  selected,
  onSelect,
  onGeometryChange,
  onTouched,
}: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const cacheRef = useRef<RenderCache | null>(null);

  // Live copies, so the draw loop never waits on a React render.
  const sceneRef = useRef(scene);
  const nailsRef = useRef(scene.nails);
  const selectedRef = useRef(selected);
  const dragRef = useRef<Drag | null>(null);
  const frameRef = useRef<number | null>(null);
  /** CSS pixels per photo pixel. */
  const fitRef = useRef(1);
  /** Canvas pixels per photo pixel. Above what the screen needs, so zooming in
   *  shows real detail rather than a blown-up blur. */
  const renderScaleRef = useRef(1);
  /** Zoom is a transform on the canvas, so pinching never redraws a nail. */
  const viewRef = useRef<View>({ zoom: 1, x: 0, y: 0 });
  const pointersRef = useRef(new Map<number, { x: number; y: number }>());
  const pinchRef = useRef<Pinch | null>(null);
  const lastTapRef = useRef(0);
  const [zoomed, setZoomed] = useState(false);

  const applyView = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const { zoom, x, y } = viewRef.current;
    canvas.style.transform = `translate(${x}px, ${y}px) scale(${zoom})`;
  }, []);

  /** Keeps the photo from being dragged off the edge of its own frame. */
  const clampView = useCallback(() => {
    const canvas = canvasRef.current;
    const view = viewRef.current;
    if (!canvas) return;
    view.zoom = Math.max(1, Math.min(MAX_ZOOM, view.zoom));
    const slackX = (canvas.clientWidth * (view.zoom - 1)) / 2;
    const slackY = (canvas.clientHeight * (view.zoom - 1)) / 2;
    view.x = Math.max(-slackX, Math.min(slackX, view.x));
    view.y = Math.max(-slackY, Math.min(slackY, view.y));
  }, []);

  const setView = useCallback(
    (next: View) => {
      viewRef.current = next;
      clampView();
      applyView();
      setZoomed(viewRef.current.zoom > 1.01);
    },
    [applyView, clampView],
  );

  const draw = useCallback(() => {
    frameRef.current = null;
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;

    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const scale = renderScaleRef.current;
    const live: Scene = { image: sceneRef.current.image, nails: nailsRef.current };

    if (mode === "photo") {
      renderPhoto(context, live, scale);
    } else if (mode === "place") {
      // Outlines are measured against the screen, not the canvas, so they stay
      // the same weight however much detail the canvas is holding.
      renderOutlines(context, live, {
        scale,
        selected: selectedRef.current,
        pixelRatio: ratio * (scale / Math.max(fitRef.current * ratio, 1e-6)),
      });
    } else {
      cacheRef.current ??= createRenderCache();
      renderScene(context, live, { scale, cache: cacheRef.current });
    }
  }, [mode]);

  const schedule = useCallback(() => {
    if (frameRef.current !== null) return;
    frameRef.current = requestAnimationFrame(draw);
  }, [draw]);

  /** Fits the photo into whatever space is left over, and redraws. */
  const resize = useCallback(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas) return;

    const { width: boxWidth, height: boxHeight } = wrap.getBoundingClientRect();
    const { width, height } = sceneRef.current.image;
    if (boxWidth < 1 || boxHeight < 1) return;

    const fit = Math.min(boxWidth / width, boxHeight / height);
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    fitRef.current = fit;
    // Hold more detail than the screen needs so a pinch reveals something, but
    // never more than the photo itself has — beyond that there is nothing to see
    // and it is only memory. The ceiling is the sharper copy when there is one,
    // so zooming in shows real detail rather than a bigger blur.
    const source = photoSource(sceneRef.current.image);
    const available = source.width === 0 ? 1 : source.width / width;
    renderScaleRef.current = Math.min(Math.max(1, available), fit * ratio * ZOOM_DETAIL);

    applyView();
    canvas.style.width = `${width * fit}px`;
    canvas.style.height = `${height * fit}px`;
    const backingWidth = Math.round(width * renderScaleRef.current);
    const backingHeight = Math.round(height * renderScaleRef.current);
    if (canvas.width !== backingWidth || canvas.height !== backingHeight) {
      canvas.width = backingWidth;
      canvas.height = backingHeight;
    }
    draw();
  }, [draw, applyView]);

  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    // The address bar sliding away resizes the page constantly on a phone, so
    // this watches the box rather than the window.
    const observer = new ResizeObserver(resize);
    observer.observe(wrap);
    resize();
    return () => observer.disconnect();
  }, [resize]);

  // Everything the draw loop reads is copied over here rather than while
  // rendering, so a drag in progress is never overwritten mid-gesture.
  useEffect(() => {
    sceneRef.current = scene;
    selectedRef.current = selected;
    if (!dragRef.current) nailsRef.current = scene.nails;
    schedule();
  }, [scene, selected, mode, schedule]);

  useEffect(() => {
    return () => {
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
      if (cacheRef.current) disposeRenderCache(cacheRef.current);
      cacheRef.current = null;
    };
  }, []);

  /** Where on the photo a finger landed, with the zoom taken back out. */
  const toPhoto = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const { zoom } = viewRef.current;
    return {
      x: (event.clientX - rect.left) / zoom / fitRef.current,
      y: (event.clientY - rect.top) / zoom / fitRef.current,
    };
  };

  const nailUnder = (point: { x: number; y: number }): NailId | null => {
    // Later nails are drawn on top, so check them first.
    for (let i = NAIL_IDS.length - 1; i >= 0; i--) {
      const id = NAIL_IDS[i];
      if (containsPoint(nailsRef.current[id].geometry, point)) return id;
    }
    return null;
  };

  const onPointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    pointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });

    // Two fingers means looking around, whatever screen this is.
    if (pointersRef.current.size === 2) {
      dragRef.current = null;
      const [a, b] = [...pointersRef.current.values()];
      const rect = event.currentTarget.getBoundingClientRect();
      pinchRef.current = {
        gap: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
        from: { ...viewRef.current },
        anchorX: (a.x + b.x) / 2 - rect.left - rect.width / 2,
        anchorY: (a.y + b.y) / 2 - rect.top - rect.height / 2,
        startX: (a.x + b.x) / 2,
        startY: (a.y + b.y) / 2,
      };
      return;
    }
    if (pointersRef.current.size > 2) return;

    // Two taps in quick succession: in for a closer look, or back out again.
    const now = Date.now();
    if (now - lastTapRef.current < 300) {
      lastTapRef.current = 0;
      setView(viewRef.current.zoom > 1.01 ? { zoom: 1, x: 0, y: 0 } : { zoom: TAP_ZOOM, x: 0, y: 0 });
      return;
    }
    lastTapRef.current = now;

    if (mode === "view" || mode === "photo") return;
    const point = toPhoto(event);

    if (mode === "polish") {
      const tapped = nailUnder(point);
      // Tapping the chosen nail again lets go of it, so "back to all five" never
      // needs a button of its own.
      onSelect?.(tapped === selectedRef.current ? null : tapped);
      return;
    }

    const target = nailUnder(point);
    if (!target) {
      onSelect?.(null);
      return;
    }

    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = {
      pointerId: event.pointerId,
      id: target,
      lastX: point.x,
      lastY: point.y,
      moved: false,
    };
    if (target !== selectedRef.current) onSelect?.(target);
  };

  const onPointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (pointersRef.current.has(event.pointerId)) {
      pointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    }

    const pinch = pinchRef.current;
    if (pinch && pointersRef.current.size >= 2) {
      const [a, b] = [...pointersRef.current.values()];
      const gap = Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
      const zoom = Math.max(1, Math.min(MAX_ZOOM, (pinch.from.zoom * gap) / pinch.gap));
      const grown = zoom / pinch.from.zoom;
      const midX = (a.x + b.x) / 2;
      const midY = (a.y + b.y) / 2;
      setView({
        zoom,
        // Keep whatever is between the fingers between the fingers, and follow
        // them if they travel, so pinching and panning are the one gesture.
        x: pinch.from.x + pinch.anchorX * (1 - grown) + (midX - pinch.startX),
        y: pinch.from.y + pinch.anchorY * (1 - grown) + (midY - pinch.startY),
      });
      return;
    }

    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;

    const point = toPhoto(event);
    const nail = nailsRef.current[drag.id];
    const geometry = translate(nail.geometry, point.x - drag.lastX, point.y - drag.lastY);

    if (!drag.moved) {
      drag.moved = true;
      onTouched?.();
    }
    drag.lastX = point.x;
    drag.lastY = point.y;
    nailsRef.current = { ...nailsRef.current, [drag.id]: { geometry, style: nail.style } };
    schedule();
  };

  const endDrag = (event: React.PointerEvent<HTMLCanvasElement>) => {
    pointersRef.current.delete(event.pointerId);
    if (pointersRef.current.size < 2) pinchRef.current = null;

    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    dragRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    // Only now does React hear about it: one update per drag, not one per frame.
    if (drag.moved) onGeometryChange?.(drag.id, nailsRef.current[drag.id].geometry);
  };

  return (
    <div ref={wrapRef} className={styles.wrap}>
      <canvas
        ref={canvasRef}
        className={styles.canvas}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
      />
      {zoomed && (
        <button
          type="button"
          className={styles.reset}
          onClick={() => setView({ zoom: 1, x: 0, y: 0 })}
        >
          Fit
        </button>
      )}
    </div>
  );
}
