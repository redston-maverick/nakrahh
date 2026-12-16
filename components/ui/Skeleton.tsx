import styles from "./Skeleton.module.css";

interface BoneProps {
  /** CSS width, e.g. 120 or "60%". */
  w: number | string;
  /** CSS height in px. */
  h: number;
  /** Border radius in px; defaults to a soft 6px, use 999 for pills and circles. */
  r?: number;
  className?: string;
}

/** One grey placeholder block that gently breathes. Build screen-shaped skeletons out of these. */
export function Bone({ w, h, r = 6, className }: BoneProps) {
  return (
    <span
      className={`${styles.bone} ${className ?? ""}`}
      style={{ width: w, height: h, borderRadius: r }}
      aria-hidden="true"
    />
  );
}

/** Wraps a skeleton so screen readers hear one short label instead of a pile of empty boxes. */
export function SkeletonRegion({
  label,
  children,
  className,
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`${styles.region} ${className ?? ""}`}
      role="status"
      aria-label={label}
      aria-busy="true"
    >
      {children}
    </div>
  );
}

/** A list row: a short time-ish bar on the left, two text bars on the right. */
export function RowBones({
  count = 4,
  tall = false,
}: {
  count?: number;
  tall?: boolean;
}) {
  return (
    <div className={styles.rows}>
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className={`${styles.row} ${tall ? styles.rowTall : ""}`}>
          <Bone w={68} h={14} />
          <div className={styles.text}>
            <Bone w={i % 2 ? "58%" : "44%"} h={16} />
            <Bone w={i % 3 ? "36%" : "48%"} h={12} />
          </div>
        </div>
      ))}
    </div>
  );
}
