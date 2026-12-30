"use client";

import { cn } from "cn";
import { useEffect, useState } from "react";
import { z } from "zod";

import { listDivider, rowMeta, rowName, sectionCard } from "@/components/admin/athletes/styles";
import { ATTENDANCE_STATUSES, type ClassRef, type LogEntry } from "@/lib/attendance/classes";
import { momentLabel } from "@/lib/attendance/dates";
import { ATTENDANCE_API } from "@/lib/attendance/marks";

import { STATUS_LABEL } from "./labels";

/*
 * "Registro de cambios" of a class (brief 6.9): who marked or corrected what, and when. It
 * has no artboard: it uses the rows of the athlete profile, like "Historial de nivel".
 */

export const LOG_ERROR = "No pudimos cargar el registro de cambios. Revisa tu conexión.";
export const LOG_LOADING = "Cargando registro de cambios…";

const status = z.enum(ATTENDANCE_STATUSES).nullable();
const responseSchema = z.object({
  entries: z.array(
    z.object({
      id: z.number(),
      athleteName: z.string(),
      from: status,
      to: status,
      markedAt: z.string(),
      markedBy: z.string().nullable(),
    }),
  ),
});

async function fetchLog({ groupId, date, startsAt }: ClassRef, signal: AbortSignal): Promise<LogEntry[]> {
  const response = await fetch(`${ATTENDANCE_API}?${new URLSearchParams({ groupId, date, startsAt })}`, { signal });
  if (!response.ok) throw new Error(`attendance log: ${response.status}`);
  return responseSchema.parse(await response.json()).entries;
}

function changeText({ from, to }: LogEntry): string {
  const next = to ? STATUS_LABEL[to] : "";
  return from && from !== to ? `De ${STATUS_LABEL[from]} a ${next}` : next;
}

/** `version` changes when the class does, to read the log again. */
export function ClassLog({ item, version }: { item: ClassRef; version: string }) {
  const { groupId, date, startsAt } = item;
  const [log, setLog] = useState<LogEntry[] | "loading" | "error">("loading");

  useEffect(() => {
    const controller = new AbortController();
    fetchLog({ groupId, date, startsAt }, controller.signal)
      .then(setLog)
      .catch(() => {
        if (!controller.signal.aborted) setLog("error");
      });
    return () => controller.abort();
  }, [groupId, date, startsAt, version]);

  return (
    <section className={sectionCard} aria-labelledby="registro-de-cambios">
      <h3 id="registro-de-cambios" className="m-0 mb-4 text-lg leading-[normal] font-bold">
        Registro de cambios
      </h3>
      {typeof log === "string" ? (
        <p role="status" className={rowMeta}>
          {log === "error" ? LOG_ERROR : LOG_LOADING}
        </p>
      ) : (
        <ul className="m-0 list-none p-0">
          {log.map((entry) => (
            <li key={entry.id} className={cn("flex flex-col gap-1 py-4", listDivider)}>
              <p className={rowName}>{`${entry.athleteName} · ${changeText(entry)}`}</p>
              <p className={rowMeta}>
                {[entry.markedBy, momentLabel(entry.markedAt)].filter(Boolean).join(" · ")}
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
