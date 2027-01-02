import { Buttons, Lead, ListCard, Loading } from "@/components/loading/parts";

/** What page.tsx shows while its data arrives: the same parts, in the same order. Change both together. */
export function PaymentsLoading() {
  return (
    <Loading className="gap-stack">
      <Lead />
      <ListCard end count={4} />
      <Buttons count={2} />
    </Loading>
  );
}
