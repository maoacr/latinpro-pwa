import { cn } from "cn";

import { note } from "@/components/admin/athletes/styles";
import type { BookingCalendar } from "@/lib/personalized/calendar";
import { type BookAction, type PersonalizedClass, whenLabel } from "@/lib/personalized/classes";

import { HourPicker, type PickerReader } from "./hour-picker";

/** What happens to the coach of a class that is moved; nothing to say when it has none yet. */
function coachText({ coachName }: PersonalizedClass): string {
  return coachName ? ` · con ${coachName}. Si a la nueva hora no está libre, la academia asigna otro entrenador.` : ".";
}

/** "Mover clase": the class as it is today and the calendar to change it for. */
export function MoveClass({
  item,
  calendar,
  reader,
  today,
  action,
  detailHref,
}: {
  item: PersonalizedClass;
  calendar: BookingCalendar;
  reader: PickerReader;
  today: string;
  action: BookAction;
  detailHref: string;
}) {
  return (
    <div className="flex flex-col gap-section">
      <p role="note" className={cn(note, "m-0")}>
        {`Ahora está para: ${whenLabel(item, today)}${coachText(item)}`}
      </p>
      <HourPicker
        calendar={calendar}
        reader={reader}
        today={today}
        submitLabel="Mover clase"
        success="Clase movida"
        action={action}
        cancelHref={detailHref}
        doneHref={detailHref}
      />
    </div>
  );
}
