import { Bar, Buttons, Card, Days, FieldBox, FieldsCard, Lead, ListCard, Loading, MonthGrid, Rows, Segments, TextCard } from "./parts";

/*
 * The skeleton of each screen, with the shape of what it is about to show. The three roles use the
 * same one for the same kind of screen.
 */

/* -- Inicio -------------------------------------------------------------------------------- */

/** The greeting, then a card for each thing: her next class, her payment, her plan; or her classes of today. */
export function PersonHomeLoading() {
  return (
    <Loading className="gap-stack">
      <TextCard lines={1} />
      <TextCard />
      <TextCard />
      <TextCard />
      <Buttons count={2} />
    </Loading>
  );
}

/* -- Lists --------------------------------------------------------------------------------- */

/** Any list of people or things without filters. */
export function ListLoading({ avatar = false, lead = false }: { avatar?: boolean; lead?: boolean }) {
  return (
    <Loading>
      {lead ? <Lead /> : null}
      <ListCard avatar={avatar} />
    </Loading>
  );
}

/** A list under its tabs. */
export function FilteredListLoading({ tabs = 2, lead = false, search = false }: { tabs?: number; lead?: boolean; search?: boolean }) {
  return (
    <Loading>
      {lead ? <Lead /> : null}
      {search ? <FieldBox /> : null}
      <Segments items={tabs} />
      <ListCard end />
    </Loading>
  );
}

/** "Documentos": what is asked for, each with its state. */
export function DocumentsLoading({ tabs = false }: { tabs?: boolean }) {
  return (
    <Loading>
      {tabs ? <Segments items={2} /> : <Lead />}
      <ListCard end count={4} />
      {tabs ? <TextCard /> : null}
    </Loading>
  );
}

/* -- Calendar ------------------------------------------------------------------------------ */

/** A week with its days and the classes of one of them: "Horarios", "Agenda" and "Asistencia". */
export function DayLoading({ lead = false }: { lead?: boolean }) {
  return (
    <Loading>
      {lead ? <Lead /> : null}
      <Days />
      <TextCard lines={3} />
      <TextCard lines={3} />
    </Loading>
  );
}

/* -- One thing ------------------------------------------------------------------------------- */

/** The record of a person: who she is, its tabs and the first cards. */
export function ProfileLoading({ tabs = 6 }: { tabs?: number }) {
  return (
    <Loading>
      <Card className="flex items-center gap-3">
        <Bar className="size-14" />
        <span className="flex min-w-0 flex-1 flex-col gap-3">
          <Bar className="h-4 w-2/5" />
          <Bar className="h-3 w-3/5" />
        </span>
      </Card>
      {tabs ? <Segments items={tabs} /> : null}
      <Card className="flex flex-col gap-2">
        <Bar className="h-4 w-44" />
        <Rows count={4} />
      </Card>
    </Loading>
  );
}

/** What is left to do, the figures of the month and its list: the personalized classes of the athlete. */
export function SummaryLoading() {
  return (
    <Loading>
      <Lead />
      <TextCard lines={3} />
      <TextCard />
      <ListCard end count={3} />
    </Loading>
  );
}

/** The calendar where a class is booked: its month and the hours of a day. `picker`: an admin chooses first for whom. */
export function BookingLoading({ picker = false }: { picker?: boolean }) {
  return (
    <Loading>
      {picker ? (
        <Card>
          <FieldBox label />
        </Card>
      ) : null}
      <Bar className="h-11 w-full opacity-50" />
      <Card className="flex flex-col gap-stack">
        <MonthGrid />
        <Rows count={3} />
      </Card>
      <Buttons count={2} />
    </Loading>
  );
}

/** One payment, one class: its data and what can be done with it. `assign`: an admin chooses who gives it. */
export function DetailLoading({ lead = false, assign = false }: { lead?: boolean; assign?: boolean }) {
  return (
    <Loading>
      {lead ? <Lead /> : null}
      <Card className="flex flex-col gap-2">
        <Bar className="h-7 w-24" />
        <Rows count={3} />
      </Card>
      {assign ? <ListCard count={3} /> : null}
      <Buttons count={2} />
    </Loading>
  );
}

export function FormLoading({ fields = 4, cards = 1 }: { fields?: number; cards?: number }) {
  return (
    <Loading>
      {Array.from({ length: cards }, (_, index) => (
        <FieldsCard key={index} fields={fields} />
      ))}
      <Buttons count={2} />
    </Loading>
  );
}
