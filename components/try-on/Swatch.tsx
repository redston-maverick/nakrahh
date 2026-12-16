"use client";

import { useEffect, useRef } from "react";
import { renderSwatch } from "@/lib/try-on/renderer/swatch.ts";
import type { NailStyle } from "@/lib/try-on/types.ts";

/** A small picture of what a choice will actually look like. */
export function Swatch({ style, size = 44 }: { style: NailStyle; size?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (canvas) renderSwatch(canvas, style, size);
  }, [style, size]);

  return <canvas ref={ref} aria-hidden="true" />;
}
