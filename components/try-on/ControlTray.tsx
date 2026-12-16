"use client";

import { useState } from "react";
import { Segmented } from "@/components/ui/Segmented";
import {
  COLORS,
  COLOR_GROUPS,
  DESIGNS,
  DESIGN_GROUPS,
  FINISHES,
  LENGTHS,
  LOOKS,
  LOOK_GROUPS,
  SHAPES,
  defaultParamsFor,
  groupOfColor,
  groupOfDesign,
  type ColorGroup,
  type LookGroup,
} from "@/lib/try-on/catalog/index.ts";
import type {
  DesignGroup,
  DesignId,
  FinishId,
  NailLengthId,
  NailShapeId,
  NailStyle,
} from "@/lib/try-on/types.ts";
import { Swatch } from "./Swatch";
import styles from "./ControlTray.module.css";

type Tab = "looks" | "shape" | "color" | "finish" | "design";

const TABS = [
  { value: "looks", label: "Looks" },
  { value: "shape", label: "Shape" },
  { value: "color", label: "Colour" },
  { value: "finish", label: "Finish" },
  { value: "design", label: "Design" },
] as const;

interface Props {
  /** The look currently being edited: one nail's, or the one they all share. */
  style: NailStyle;
  shape: NailShapeId;
  length: NailLengthId;
  onStyle: (patch: Partial<NailStyle>) => void;
  onLook: (style: NailStyle) => void;
  onShape: (shape: NailShapeId) => void;
  onLength: (length: NailLengthId) => void;
}

/**
 * Choosing how the nails look.
 *
 * Looks come first and are the default, because "Classic French" is a choice
 * anyone can make while "cat-eye finish" is not. The switcher sits above the
 * choices and the Done button below them, so the thing tapped most often is
 * nearest the thumb and the thing tapped once is furthest from it.
 *
 * There are seventy-odd colours and two dozen designs, so each of those opens
 * on a family — Reds, Pastels, Pattern — rather than one endless row. Every
 * swatch is drawn by the real renderer, so nothing here promises something the
 * nail will not do.
 */
export function ControlTray({ style, shape, length, onStyle, onLook, onShape, onLength }: Props) {
  const [tab, setTab] = useState<Tab>("looks");

  return (
    <div className={styles.tray}>
      <Segmented label="What to change" value={tab} options={TABS} onChange={setTab} size="sm" />
      {tab === "looks" && <LooksRow style={style} onLook={onLook} />}
      {tab === "shape" && (
        <ShapeRows shape={shape} length={length} onShape={onShape} onLength={onLength} />
      )}
      {tab === "color" && <ColorsRow style={style} onStyle={onStyle} />}
      {tab === "finish" && <FinishesRow style={style} onStyle={onStyle} />}
      {tab === "design" && <DesignsRow style={style} onStyle={onStyle} />}
    </div>
  );
}

/** The family chips that sit above a long list. */
function Groups<T extends string>({
  label,
  groups,
  value,
  onChange,
}: {
  label: string;
  groups: readonly T[];
  value: T;
  onChange: (group: T) => void;
}) {
  return (
    <div className={styles.groups} role="radiogroup" aria-label={label}>
      {groups.map((group) => (
        <button
          key={group}
          type="button"
          role="radio"
          aria-checked={group === value}
          className={styles.group}
          onClick={() => onChange(group)}
        >
          {group}
        </button>
      ))}
    </div>
  );
}

function sameLook(a: NailStyle, b: NailStyle): boolean {
  return (
    a.colorId === b.colorId &&
    a.finishId === b.finishId &&
    a.designId === b.designId &&
    JSON.stringify(a.designParams) === JSON.stringify(b.designParams)
  );
}

function LooksRow({ style, onLook }: { style: NailStyle; onLook: (style: NailStyle) => void }) {
  const [group, setGroup] = useState<LookGroup>("Everyday");
  return (
    <>
      <Groups label="Kind of look" groups={LOOK_GROUPS} value={group} onChange={setGroup} />
      <div className={styles.row} role="listbox" aria-label="Looks">
        {LOOKS.filter((look) => look.group === group).map((look) => (
          <button
            key={look.id}
            type="button"
            role="option"
            aria-selected={sameLook(style, look.style)}
            className={styles.card}
            onClick={() => onLook(look.style)}
          >
            <Swatch style={look.style} size={46} />
            <span className={styles.cardName}>{look.name}</span>
          </button>
        ))}
      </div>
    </>
  );
}

function ShapeRows({
  shape,
  length,
  onShape,
  onLength,
}: {
  shape: NailShapeId;
  length: NailLengthId;
  onShape: (shape: NailShapeId) => void;
  onLength: (length: NailLengthId) => void;
}) {
  return (
    <>
      <div className={styles.pills} role="radiogroup" aria-label="Nail shape">
        {SHAPES.map((option) => (
          <button
            key={option.id}
            type="button"
            role="radio"
            aria-checked={shape === option.id}
            className={styles.pill}
            onClick={() => onShape(option.id)}
          >
            {option.name}
          </button>
        ))}
      </div>
      <div className={styles.pills} role="radiogroup" aria-label="Nail length">
        {LENGTHS.map((option) => (
          <button
            key={option.id}
            type="button"
            role="radio"
            aria-checked={length === option.id}
            className={styles.pill}
            onClick={() => onLength(option.id)}
          >
            {option.name}
          </button>
        ))}
      </div>
    </>
  );
}

function ColorsRow({ style, onStyle }: { style: NailStyle; onStyle: (patch: Partial<NailStyle>) => void }) {
  const [group, setGroup] = useState<ColorGroup>(() => groupOfColor(style.colorId));
  return (
    <>
      <Groups label="Colour family" groups={COLOR_GROUPS} value={group} onChange={setGroup} />
      <div className={styles.row} role="listbox" aria-label="Colours">
        {COLORS.filter((color) => color.group === group).map((color) => (
          <button
            key={color.id}
            type="button"
            role="option"
            aria-selected={style.colorId === color.id}
            aria-label={color.name}
            title={color.name}
            className={styles.dot}
            onClick={() => onStyle({ colorId: color.id })}
          >
            <span className={styles.dotFill} style={{ background: color.hex }} />
          </button>
        ))}
      </div>
    </>
  );
}

function FinishesRow({ style, onStyle }: { style: NailStyle; onStyle: (patch: Partial<NailStyle>) => void }) {
  return (
    <div className={styles.row} role="listbox" aria-label="Finishes">
      {FINISHES.map((finish) => (
        <button
          key={finish.id}
          type="button"
          role="option"
          aria-selected={style.finishId === finish.id}
          className={styles.card}
          onClick={() => onStyle({ finishId: finish.id as FinishId })}
        >
          <Swatch style={{ ...style, finishId: finish.id }} size={46} />
          <span className={styles.cardName}>{finish.name}</span>
        </button>
      ))}
    </div>
  );
}

function DesignsRow({ style, onStyle }: { style: NailStyle; onStyle: (patch: Partial<NailStyle>) => void }) {
  const [group, setGroup] = useState<DesignGroup>(() => groupOfDesign(style.designId));
  return (
    <>
      <Groups label="Kind of design" groups={DESIGN_GROUPS} value={group} onChange={setGroup} />
      <div className={styles.row} role="listbox" aria-label="Designs">
        {DESIGNS.filter((design) => design.group === group).map((design) => {
          const preview: NailStyle = {
            ...style,
            designId: design.id as DesignId,
            designParams: defaultParamsFor(design.id),
          };
          return (
            <button
              key={design.id}
              type="button"
              role="option"
              aria-selected={style.designId === design.id}
              className={styles.card}
              onClick={() =>
                onStyle({ designId: design.id, designParams: defaultParamsFor(design.id) })
              }
            >
              <Swatch style={preview} size={46} />
              <span className={styles.cardName}>{design.name}</span>
            </button>
          );
        })}
      </div>
    </>
  );
}
