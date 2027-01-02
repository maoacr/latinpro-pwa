import { Bar, Buttons, ListCard, Loading } from "@/components/loading/parts";

/** What page.tsx shows while its data arrives: the same parts, in the same order. Change both together. */
export function PackagesLoading() {
  return (
    <Loading>
      <Bar className="h-5 w-52" />
      <ListCard end />
      <Buttons />
      <Bar className="h-5 w-52" />
      <ListCard end count={3} />
    </Loading>
  );
}
