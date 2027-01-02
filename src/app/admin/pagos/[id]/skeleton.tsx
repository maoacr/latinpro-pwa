import { Buttons, Lead, ListCard, Loading } from "@/components/loading/parts";

/** What page.tsx shows while its data arrives: the same parts, in the same order. Change both together. */
export function ReceiptLoading() {
  return (
    <Loading className="gap-4">
      <Lead />
      <div className="min-h-60 rounded-[1.75rem] border border-dashed border-accent/40 bg-primary/14" />
      <ListCard count={4} />
      <Buttons count={2} />
    </Loading>
  );
}
