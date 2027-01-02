"use client";

import { cn } from "cn";

import { ErrorText } from "@/components/admin/payments/action-sheet";
import { HISTORY_LABEL } from "@/components/attendance/labels";
import { choiceItem, choiceTrack } from "@/components/attendance/styles";
import { ATTENDANCE_STATUSES } from "@/lib/attendance/classes";
import type { MarkAction, PersonalizedClass } from "@/lib/personalized/classes";

import { useClassChange } from "./use-class-change";

/** "Asistió / No asistió" of one personalized class (ADR-0013). One tap saves it; it needs signal. */
export function MarkClass({ item, action }: { item: PersonalizedClass; action: MarkAction }) {
  const { pending, error, send } = useClassChange({ success: "Asistencia guardada", noticeHours: 0 });
  return (
    <div className="flex flex-col gap-2">
      <div role="group" aria-label={`Asistencia de ${item.athleteName}`} className={cn(choiceTrack, "w-full md:w-fit")}>
        {ATTENDANCE_STATUSES.map((status) => (
          <button
            key={status}
            type="button"
            aria-pressed={item.attendance === status}
            disabled={pending}
            className={cn(choiceItem, "h-10 flex-1 px-4 type-meta md:flex-none")}
            onClick={() => (item.attendance === status ? undefined : void send(() => action(status)))}
          >
            {HISTORY_LABEL[status]}
          </button>
        ))}
      </div>
      <ErrorText text={error} />
    </div>
  );
}
