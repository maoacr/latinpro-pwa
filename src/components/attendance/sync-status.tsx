"use client";

import { cn } from "cn";
import Link from "@/components/navigation/app-link";
import { useMemo } from "react";

import { loadErrorCard, loadErrorTitle, note } from "@/components/admin/athletes/styles";
import { reasonBox } from "@/components/payments/styles";
import type { AttendanceClass } from "@/lib/attendance/classes";
import { LOGIN_PATH } from "@/lib/auth/roles";

import { STATUS_LABEL, classTitle, rejectText, toSyncText } from "./labels";
import { cardTitle, wideButton } from "./styles";
import { type Notice, useAttendanceSync } from "./sync-provider";

/*
 * State of the marks of this device: "Entrenador · … · asistencia" (sin conexión),
 * "sincronizando", "error guardar" and "conflicto" (ADR-0027). Shared by the coach and
 * the admin.
 */

export const OFFLINE_TEXT =
  "Puedes seguir marcando. Los registros se guardan en este dispositivo y se sincronizarán al recuperar la señal.";
export const SYNCING_TEXT = "Sincronizando…";
export const ERROR_TITLE = "No pudimos guardar la asistencia";
export const ERROR_TEXT = "Tus marcas siguen aquí. Revisa tu conexión y reintenta.";
export const SESSION_TITLE = "Tu sesión terminó";
export const SESSION_TEXT = "Tus marcas siguen en este dispositivo. Ingresa de nuevo para sincronizarlas.";
export const CONFLICT_TITLE = "Otra persona cambió esta asistencia";
export const REJECTED_TITLE = "No se guardó una marca";

const alertText = "m-0 type-meta leading-normal font-medium text-foreground";

/** Where to find the name of the athlete of a mark: marks only hold ids. */
type Names = { classes?: readonly AttendanceClass[]; athlete?: { id: string; name: string } };

function NoticeCard({ notice, classes = [], athlete }: { notice: Notice } & Names) {
  const { dismiss } = useAttendanceSync();
  const { mark } = notice;
  const item = classes.find(
    ({ groupId, date, startsAt }) => groupId === mark.groupId && date === mark.date && startsAt === mark.startsAt,
  );
  const known = [...(item?.athletes ?? []), ...(athlete ? [athlete] : [])];
  const name = known.find(({ id }) => id === mark.athleteId)?.name ?? "La deportista";
  const isConflict = notice.kind === "conflict";
  return (
    <div role="alert" className={cn(loadErrorCard, "gap-2 p-4")}>
      <p className={loadErrorTitle}>{isConflict ? CONFLICT_TITLE : REJECTED_TITLE}</p>
      {item ? <p className={alertText}>{classTitle(item)}</p> : null}
      <p className={alertText}>
        {isConflict
          ? `${name} figura como "${STATUS_LABEL[notice.final.status]}"${
              notice.final.markedBy ? ` por ${notice.final.markedBy}` : ""
            }. Se muestra el valor final.`
          : rejectText(notice.reason, name)}
      </p>
      <button type="button" className={cn(wideButton, "mt-2 md:w-fit")} onClick={() => dismiss(notice)}>
        {isConflict ? "Aceptar el valor final" : "Entendido"}
      </button>
    </div>
  );
}

function FailureCard({ title, text, children }: { title: string; text: string; children: React.ReactNode }) {
  return (
    <div role="alert" className={loadErrorCard}>
      <p className={cn(loadErrorTitle, cardTitle)}>{title}</p>
      <p className={alertText}>{text}</p>
      {children}
    </div>
  );
}

export function SyncStatus(names: Names) {
  const { online, syncing, failure, pending, notices, retry } = useAttendanceSync();
  const waiting = pending.size;
  const isOffline = !online || (waiting > 0 && failure === "network");
  const status = useMemo(() => {
    if (syncing && waiting > 0) return { style: note, text: SYNCING_TEXT };
    if (isOffline) return { style: reasonBox, text: OFFLINE_TEXT };
    return null;
  }, [isOffline, syncing, waiting]);

  return (
    <>
      <div role="status" className="flex flex-col gap-2 empty:hidden">
        {status ? <p className={cn("m-0", status.style)}>{status.text}</p> : null}
        {waiting > 0 && !syncing ? <p className={cn("m-0", reasonBox)}>{toSyncText(waiting)}</p> : null}
      </div>
      {failure === "server" && waiting > 0 ? (
        <FailureCard title={ERROR_TITLE} text={ERROR_TEXT}>
          <button type="button" className={cn(wideButton, "md:w-fit")} disabled={syncing} onClick={() => void retry()}>
            Reintentar
          </button>
        </FailureCard>
      ) : null}
      {failure === "session" && waiting > 0 ? (
        <FailureCard title={SESSION_TITLE} text={SESSION_TEXT}>
          <Link href={LOGIN_PATH} className={cn(wideButton, "md:w-fit")}>
            Ingresar
          </Link>
        </FailureCard>
      ) : null}
      {notices.map((entry) => (
        <NoticeCard key={entry.mark.id} notice={entry} {...names} />
      ))}
    </>
  );
}
