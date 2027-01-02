import { Bar, Buttons, Card, Lead, Loading } from "@/components/loading/parts";

/** What page.tsx shows while its data arrives: the same parts, in the same order. Change both together. */
export function AdminHomeLoading() {
  return (
    <Loading>
      <Lead />
      <div className="grid gap-4 md:grid-cols-2">
        {[0, 1, 2, 3].map((index) => (
          <Card key={index} className="flex flex-col gap-3 rounded-3xl p-4 md:p-4">
            <Bar className="h-3 w-32" />
            <Bar className="h-6 w-14" />
          </Card>
        ))}
      </div>
      <Buttons count={2} />
    </Loading>
  );
}
