import { Bone, RowBones, SkeletonRegion } from "@/components/ui/Skeleton";
import styles from "./ScheduleSkeleton.module.css";

/** The whole schedule screen as placeholders: date header, two period chips, a few timeline rows. */
export function ScheduleSkeleton() {
  return (
    <SkeletonRegion label="Loading schedule">
      <div className={styles.header}>
        <Bone w={44} h={44} r={999} className={styles.arrow} />
        <div className={styles.heading}>
          <Bone w={96} h={12} />
          <Bone w={200} h={30} />
        </div>
        <Bone w={44} h={44} r={999} className={styles.arrow} />
      </div>
      <DayBones />
    </SkeletonRegion>
  );
}

/** Just the day part: period chips and timeline rows. Used while one day's appointments load. */
export function DayBones() {
  return (
    <>
      <div className={styles.chips}>
        <Bone w="100%" h={72} r={14} />
        <Bone w="100%" h={72} r={14} />
      </div>
      <RowBones count={4} tall />
    </>
  );
}

/** Seven week rows: day box, availability strip, status text. */
export function WeekBones() {
  return (
    <SkeletonRegion label="Loading week" className={styles.week}>
      {Array.from({ length: 7 }, (_, i) => (
        <div key={i} className={styles.weekRow}>
          <Bone w={44} h={48} r={12} />
          <Bone w="100%" h={10} r={5} />
          <div className={styles.weekStatus}>
            <Bone w={72} h={14} />
            <Bone w={56} h={11} />
          </div>
        </div>
      ))}
    </SkeletonRegion>
  );
}

/** The day panel under the month grid while its bookings load. */
export function PanelBones() {
  return (
    <SkeletonRegion label="Loading day" className={styles.panel}>
      <div className={styles.panelHead}>
        <div className={styles.panelTitle}>
          <Bone w={180} h={16} />
          <Bone w={110} h={12} />
        </div>
        <Bone w={84} h={28} r={999} />
      </div>
      <RowBones count={2} />
    </SkeletonRegion>
  );
}

/** Two option rows, the shape of "Earliest available" and "Choose a time". */
export function OptionBones() {
  return (
    <SkeletonRegion label="Checking availability" className={styles.options}>
      {[0, 1].map((i) => (
        <div key={i} className={styles.option}>
          <Bone w={20} h={20} r={999} />
          <div className={styles.optionText}>
            <Bone w={i ? 104 : 128} h={12} />
            <Bone w={i ? 132 : 168} h={16} />
          </div>
        </div>
      ))}
    </SkeletonRegion>
  );
}
