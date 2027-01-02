"use client";

import { cn } from "cn";
import Link from "@/components/navigation/app-link";
import { type ReactNode, useEffect, useRef, useSyncExternalStore } from "react";

import { listDivider, note, rowMeta, rowName, secondaryButton, sectionCard } from "@/components/admin/athletes/styles";
import { screenTitle } from "@/components/app-shell/shell-nav";
import { StateBadge } from "@/components/schedule/state-badge";
import { ADMIN_ATTENDANCE_PATH, COACH_ATTENDANCE_PATH } from "@/lib/attendance/classes";
import { bogotaMoment, longDay, momentLabel } from "@/lib/attendance/dates";
import { type AppRole, LOGIN_PATH, ROLE_HOME } from "@/lib/auth/roles";
import { timeRange } from "@/lib/groups/blocks";
import { type KeptClass, comingDays } from "@/lib/offline/summary";

import { RetryButton } from "./retry-button";
import { SignalNote } from "./signal-note";
import { useReturn } from "./use-return";

/*
 * "Sin conexión" of the three roles (ADR-0027): the classes and the plan this device kept, with
 * the date they are from. The banner and "Reintentar" are the ones of "Sistema · … · offline";
 * no artboard draws what was kept, so its rows are the ones of "mis clases" and its plan card
 * the one of "inicio". Nothing here says "mañana" or "próxima": the page may be of another day.
 */

export const NOTHING_LEFT = "No hay más clases en lo que guardó este dispositivo.";

export const NEEDS: Record<AppRole, string> = {
  athlete: "Para pagar, subir documentos, agendar o cambiar algo necesitas conexión.",
  coach: "Para ver la ficha de una deportista o cambiar algo necesitas conexión.",
  admin: "Para ver fichas y pagos, o cambiar algo, necesitas conexión.",
};

const ATTENDANCE: Partial<Record<AppRole, string>> = { admin: ADMIN_ATTENDANCE_PATH, coach: COACH_ATTENDANCE_PATH };

const PLAN_PATH = "/deportista/plan";

/** Screens whose data is on this page. */
const COVERED = new Set<string>([
  LOGIN_PATH,
  ...Object.values(ROLE_HOME),
  "/deportista/clases",
  PLAN_PATH,
  "/entrenador/agenda",
  "/admin/horarios",
]);

const CHECK_MS = 60_000;

function everyMinute(onChange: () => void) {
  const timer = setInterval(onChange, CHECK_MS);
  document.addEventListener("visibilitychange", onChange);
  return () => {
    clearInterval(timer);
    document.removeEventListener("visibilitychange", onChange);
  };
}

function DayCard({ date, today, classes }: { date: string; today: string; classes: readonly KeptClass[] }) {
  const day = longDay(date);
  return (
    <section aria-label={day} className={sectionCard}>
      <h3 className="m-0 text-base leading-[1.3] font-bold">{date === today ? `Hoy · ${day}` : day}</h3>
      <ul className="m-0 mt-1 list-none p-0">
        {classes.map((item, index) => (
          <li key={index} className={cn("flex items-center justify-between gap-4 py-3 last:pb-0", listDivider)}>
            <div className="flex min-w-0 flex-col gap-1">
              <span className={rowName}>{`${timeRange(item)} · ${item.title}`}</span>
              {item.detail ? <span className={rowMeta}>{item.detail}</span> : null}
            </div>
            <StateBadge state={item.state} />
          </li>
        ))}
      </ul>
    </section>
  );
}

export type OfflinePageProps = {
  role: AppRole;
  /** When the server made this page. */
  renderedAt: string;
  classes: readonly KeptClass[];
  /** Last day with classes here, "YYYY-MM-DD". */
  until: string;
  /** Only the athlete has one. */
  plan?: ReactNode;
};

export function OfflinePage({ role, renderedAt, classes, until, plan }: OfflinePageProps) {
  const { wanted, state, retry } = useReturn(ROLE_HOME[role]);
  const planRef = useRef<HTMLDivElement>(null);
  const moment = useSyncExternalStore(
    everyMinute,
    () => bogotaMoment(new Date()),
    () => bogotaMoment(new Date(renderedAt)),
  );
  const [wantedPath] = wanted.split("?");
  const days = comingDays(classes, moment);
  const today = moment.slice(0, 10);
  const attendance = ATTENDANCE[role];

  useEffect(() => {
    if (wantedPath === PLAN_PATH) planRef.current?.scrollIntoView({ block: "center" });
  }, [wantedPath]);

  return (
    <div className="flex flex-col gap-6">
      <div role="status">
        <SignalNote>{`Sin conexión. Estos datos son del ${momentLabel(renderedAt)} y pueden haber cambiado.`}</SignalNote>
      </div>
      {COVERED.has(wantedPath) ? null : (
        <p role="note" className={cn("m-0", note)}>
          {`"${screenTitle(role, wantedPath)}" necesita conexión. Se abrirá cuando vuelva la señal.`}
        </p>
      )}
      {attendance ? (
        <Link href={attendance} prefetch={false} className={cn(secondaryButton, "w-full md:w-auto md:self-start")}>
          {role === "admin" ? "Ver asistencia" : "Pasar asistencia"}
        </Link>
      ) : null}
      <section aria-labelledby="clases-guardadas" className="flex flex-col gap-4">
        <h2 id="clases-guardadas" className="m-0 text-lg leading-[1.3] font-bold">
          {`Clases hasta el ${longDay(until).toLowerCase()}`}
        </h2>
        {days.length ? (
          days.map((day) => <DayCard key={day.date} today={today} {...day} />)
        ) : (
          <div className={sectionCard}>
            <p className={cn(rowMeta, "py-4 text-center")}>{NOTHING_LEFT}</p>
          </div>
        )}
      </section>
      {plan ? <div ref={planRef}>{plan}</div> : null}
      <div className="flex flex-col items-center gap-4 text-center">
        <p className={rowMeta}>{NEEDS[role]}</p>
        <RetryButton state={state} retry={retry} />
      </div>
    </div>
  );
}
