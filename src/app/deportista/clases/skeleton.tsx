import { Lead, ListCard, Loading, Segments } from "@/components/loading/parts";

/** What page.tsx shows while its data arrives: the same parts, in the same order. Change both together. */
export function MyClassesLoading() {
  return (
    <Loading>
      <Lead />
      <div className="flex flex-col gap-2">
        <Segments items={2} wide />
        <Segments items={3} wide />
      </div>
      <ListCard end />
    </Loading>
  );
}
