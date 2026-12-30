import { cn } from "cn";

import { note } from "@/components/admin/athletes/styles";
import { type BookAction, type BookableHours, type PersonalizedClass, whenLabel } from "@/lib/personalized/classes";

import { HourPicker } from "./hour-picker";

/** "Mover clase": the class as it is today and the free hours to change it for. */
export function MoveClass({
  item,
  hours,
  today,
  action,
  detailHref,
}: {
  item: PersonalizedClass;
  hours: BookableHours;
  today: string;
  action: BookAction;
  detailHref: string;
}) {
  return (
    <div className="flex flex-col gap-6">
      <p role="note" className={cn(note, "m-0")}>
        {`Ahora está para: ${whenLabel(item, today)} · con ${item.coachName}.`}
      </p>
      <HourPicker
        hours={hours}
        today={today}
        submitLabel="Mover clase"
        success="Clase movida"
        action={action}
        cancelHref={detailHref}
        doneHref={detailHref}
        initialCoachId={item.coachId}
      />
    </div>
  );
}
