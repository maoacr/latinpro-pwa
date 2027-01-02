import { Buttons, Lead, Loading, TextCard } from "@/components/loading/parts";

/** What page.tsx shows while its data arrives: the same parts, in the same order. Change both together. */
export function PlanLoading() {
  return (
    <Loading className="gap-stack">
      <Lead />
      <TextCard />
      <TextCard />
      <Buttons />
    </Loading>
  );
}
