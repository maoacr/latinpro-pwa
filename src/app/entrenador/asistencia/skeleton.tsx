import { Loading, Segments, TextCard } from "@/components/loading/parts";

/** What page.tsx shows while its data arrives: the same parts, in the same order. Change both together. */
export function CoachAttendanceLoading() {
  return (
    <Loading>
      <Segments items={4} />
      <TextCard lines={3} />
      <TextCard lines={3} />
    </Loading>
  );
}
