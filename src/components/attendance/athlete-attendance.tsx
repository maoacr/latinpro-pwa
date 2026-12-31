"use client";

import { cn } from "cn";
import { useMemo } from "react";

import { listDivider, rowMeta, rowName, sectionCard } from "@/components/admin/athletes/styles";
import { shellCard, shellCyanText } from "@/components/app-shell/shell-styles";
import { badgeTones } from "@/components/payments/styles";
import { type AthleteClass, type AthleteMonth, percent, summarize } from "@/lib/attendance/classes";
import { longDay } from "@/lib/attendance/dates";
import { currentValue, markKey } from "@/lib/attendance/marks";

import { CorrectAttendance } from "./correct-attendance";
import { HISTORY_LABEL, PENDING, TO_SYNC } from "./labels";
import { pendingText } from "./styles";
import { useAttendanceSync } from "./sync-provider";
import { SyncStatus } from "./sync-status";

/*
 * "Admin · movil|tablet|escritorio · deportista ficha asistencia" (brief 6.2, 6.9): her
 * classes of the month. "Asistencias del mes" counts only the marked classes, and "Clases
 * tomadas" the ones she came to, of the ones she pays that month. "Corregir" opens the same
 * sheet as in "Asistencia".
 *
 * Her coach reads it in "Entrenador · … · deportista perfil", without the classes she pays
 * (ADR-0036) and without "Corregir": she corrects in "Asistencia", within her days.
 */

export const NO_CLASSES_THIS_MONTH = "Esta deportista todavía no tiene clases este mes.";

function Figure({ label, value, accent = false }: { label: string; value: string; accent?: boolean }) {
  return (
    <div className={cn("flex flex-col gap-2 rounded-3xl p-4", shellCard)}>
      <dt className="text-[0.8125rem] leading-[normal] font-medium text-muted-foreground">{label}</dt>
      <dd className={cn("m-0 text-[1.625rem] leading-[normal] font-bold", accent && shellCyanText)}>{value}</dd>
    </div>
  );
}

const keyOf = (item: AthleteClass, athleteId: string) =>
  item.groupId === null ? null : markKey({ ...item, groupId: item.groupId, athleteId });

export function AthleteAttendance({
  month,
  athlete,
  userId,
}: {
  month: AthleteMonth;
  athlete: { id: string; name: string };
  /** Who corrects; null only reads. */
  userId: string | null;
}) {
  const { pending, finals } = useAttendanceSync();
  const classes = useMemo(
    () =>
      month.classes.map((item) => {
        const key = keyOf(item, athlete.id);
        return key ? currentValue(key, item, { finals, pending }) : item;
      }),
    [athlete.id, finals, month.classes, pending],
  );
  const { present, marked } = summarize(classes);
  const share = percent(present, marked);

  if (classes.length === 0) {
    return (
      <section className={sectionCard}>
        <p className={cn(rowMeta, "py-4 text-center")}>{NO_CLASSES_THIS_MONTH}</p>
      </section>
    );
  }

  return (
    <>
      <SyncStatus athlete={athlete} />
      <dl className="m-0 grid gap-4 md:grid-cols-2">
        <Figure label="Asistencias del mes" value={share === null ? "Sin marcar" : `${share} %`} accent />
        <Figure
          label="Clases tomadas"
          value={month.paidClasses === null ? String(present) : `${present} de ${month.paidClasses}`}
        />
      </dl>
      <section className={sectionCard} aria-label="Clases del mes">
        <ul className="m-0 list-none p-0">
          {classes.map((item) => {
            const key = keyOf(item, athlete.id);
            return (
              <li
                key={`${item.groupId ?? item.groupName}-${item.date}-${item.startsAt}`}
                className={cn("flex items-center justify-between gap-4 py-4", listDivider)}
              >
                <div className="flex min-w-0 flex-col gap-1">
                  <p className={rowName}>{item.groupName}</p>
                  <p className={rowMeta}>{`${longDay(item.date)} · ${item.startsAt}`}</p>
                  {key && pending.has(key) ? <p className={pendingText}>{TO_SYNC}</p> : null}
                </div>
                <div className="flex shrink-0 flex-col items-end gap-2">
                  <span
                    className={
                      item.status === null
                        ? badgeTones.neutral
                        : badgeTones[item.status === "present" ? "info" : "danger"]
                    }
                  >
                    {item.status ? HISTORY_LABEL[item.status] : PENDING}
                  </span>
                  {item.groupId && userId ? (
                    <CorrectAttendance
                      userId={userId}
                      target={{
                        groupId: item.groupId,
                        groupName: item.groupName,
                        date: item.date,
                        startsAt: item.startsAt,
                        athleteId: athlete.id,
                        athleteName: athlete.name,
                        status: item.status,
                      }}
                    />
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      </section>
    </>
  );
}
