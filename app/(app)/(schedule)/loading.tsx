import { ScheduleSkeleton } from "@/components/schedule/ScheduleSkeleton";

/** Shown by Next.js while the schedule page is being prepared. Identical to the screen's own skeleton. */
export default function ScheduleLoading() {
  return <ScheduleSkeleton />;
}
