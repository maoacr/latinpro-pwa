import { Bar, ListCard, Loading, Segments } from "@/components/loading/parts";

/** What page.tsx shows while its data arrives: the same parts, in the same order. Change both together. */
export function AttendanceLoading() {
  return (
    <Loading>
      <Segments items={2} />
      <div className="flex gap-3">
        <Bar className="h-7 w-24" />
        <Bar className="h-7 w-28" />
      </div>
      <ListCard end />
    </Loading>
  );
}
