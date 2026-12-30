"use client";

import { cn } from "cn";
import Link from "next/link";
import { useMemo } from "react";

import { pageSubtitle, pageTitle, primaryButton, secondaryButton, sectionCard } from "@/components/admin/athletes/styles";
import { Icon } from "@/components/app-shell/icons";
import { ClassHours } from "@/components/attendance/class-hours";
import { useAttendanceSync } from "@/components/attendance/sync-provider";
import {
  type AttendanceClass,
  COACH_ATTENDANCE_PATH,
  classHref,
  classState,
  hoursOn,
} from "@/lib/attendance/classes";
import { applyOverlay } from "@/lib/attendance/marks";
import { AGENDA_PATH } from "@/lib/groups/schema";

import { buttonGrid, greeting, greetingMeta } from "./styles";

/*
 * "Entrenador · movil|tablet|escritorio · inicio [vacio]" (brief 5.1, ADR-0013): her
 * classes of today, one card per time (L65), each one leading to its attendance. No rooms
 * (ADR-0036). Not shown because they do not exist yet: the note of documents about to
 * expire and the personalized classes assigned to her.
 */

export const COACH_HOME_SUBTITLE = "Tus clases de hoy.";
export const NO_CLASSES_TODAY = "No tienes clases hoy";

function NoClassesToday() {
  return (
    <section className={sectionCard} aria-labelledby="sin-clases-hoy">
      <div className="flex flex-col items-center gap-4 p-6 text-center">
        <Icon name="calendar" className="size-10 text-muted-foreground" />
        <div>
          <h2 id="sin-clases-hoy" className={cn(pageTitle, "md:text-[1.75rem]")}>
            {NO_CLASSES_TODAY}
          </h2>
          <p className={pageSubtitle}>Revisa tu agenda de la semana para ver tus próximas clases.</p>
        </div>
      </div>
    </section>
  );
}

export function CoachHome({
  firstName,
  classes: loaded,
  today,
}: {
  firstName: string;
  classes: AttendanceClass[];
  /** "YYYY-MM-DD" in Bogotá. */
  today: string;
}) {
  const { finals, pending } = useAttendanceSync();
  const classes = useMemo(() => applyOverlay(loaded, { finals, pending }), [loaded, finals, pending]);
  const hours = hoursOn(classes, today);
  if (hours.length === 0) return <NoClassesToday />;

  const inOrder = hours.flatMap((hour) => hour.classes);
  const disciplines = [...new Set(inOrder.map(({ discipline }) => discipline))];
  const next = inOrder.find(({ athletes }) => classState(athletes) === "pending");

  return (
    <div className="flex flex-col gap-4">
      <p className={cn(pageSubtitle, "mt-0 mb-2")}>{COACH_HOME_SUBTITLE}</p>
      <section className={cn(sectionCard, "flex flex-col gap-2")} aria-label="Bienvenida">
        <p className={greeting}>Hola, {firstName}</p>
        <p className={greetingMeta}>{disciplines.join(" · ")}</p>
      </section>
      <ClassHours hours={hours} pending={pending} />
      <div className={buttonGrid}>
        <Link href={next ? classHref(COACH_ATTENDANCE_PATH, next) : COACH_ATTENDANCE_PATH} className={primaryButton}>
          Pasar asistencia
        </Link>
        <Link href={AGENDA_PATH} className={secondaryButton}>
          Ver agenda
        </Link>
      </div>
    </div>
  );
}
