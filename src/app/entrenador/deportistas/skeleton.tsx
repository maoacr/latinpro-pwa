import { FieldBox, Lead, ListCard, Loading, Segments } from "@/components/loading/parts";

/** What page.tsx shows while its data arrives: the same parts, in the same order. Change both together. */
export function CoachAthletesLoading() {
  return (
    <Loading>
      <Lead />
      <FieldBox />
      <Segments items={4} />
      <ListCard avatar />
    </Loading>
  );
}
