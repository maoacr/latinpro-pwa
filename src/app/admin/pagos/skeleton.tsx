import { Bar, FieldBox, ListCard, Loading, Segments } from "@/components/loading/parts";

/** What page.tsx shows while its data arrives: the same parts, in the same order. Change both together. */
export function PaymentsInboxLoading() {
  return (
    <Loading className="gap-stack">
      <Segments items={3} wide />
      <div className="flex flex-col gap-3 md:flex-row md:items-end">
        <FieldBox label className="md:w-64" />
        <Bar className="h-control w-full opacity-50 md:w-28" />
      </div>
      <ListCard end />
    </Loading>
  );
}
