import { Bone, RowBones, SkeletonRegion } from "@/components/ui/Skeleton";
import styles from "./BookingsSkeleton.module.css";

/** The Bookings screen as placeholders: header, the folded Insights row, Today and Past lists. */
export function BookingsSkeleton({
  withHeader = true,
}: {
  withHeader?: boolean;
}) {
  return (
    <SkeletonRegion label="Loading bookings">
      {withHeader && (
        <div className={styles.header}>
          <div className={styles.topRow}>
            <Bone w={104} h={22} />
            <Bone w={68} h={14} />
          </div>
          <div className={styles.titleRow}>
            <Bone w={168} h={34} />
            <span className={styles.titleActions}>
              <Bone w={40} h={40} r={999} />
              <Bone w={92} h={38} r={999} />
            </span>
          </div>
        </div>
      )}
      <div className={styles.section}>
        <div className={styles.sectionTitle}>
          <Bone w={56} h={17} />
          <Bone w={150} h={13} />
        </div>
        <RowBones count={3} />
      </div>
      <div className={styles.section}>
        <div className={styles.sectionTitle}>
          <Bone w={44} h={17} />
        </div>
        <Bone w={96} h={12} className={styles.groupDate} />
        <RowBones count={2} />
      </div>
    </SkeletonRegion>
  );
}
