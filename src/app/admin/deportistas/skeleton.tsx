import { FieldBox, ListCard, Loading, Segments } from "@/components/loading/parts";

/** What page.tsx shows while its data arrives: the same parts, in the same order. Change both together. */
export function AthletesLoading() {
  return (
    <Loading>
      <FieldBox />
      <div className="flex flex-col gap-2">
        <Segments items={3} />
        <Segments items={3} />
        <Segments items={4} />
        <Segments items={3} />
      </div>
      <ListCard avatar />
    </Loading>
  );
}
