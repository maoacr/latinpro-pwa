"use client";

import { useSearchParams } from "next/navigation";
import { useMemo } from "react";

import { type AttendanceClass, CLASS_PARAM, type ClassRef, classHref, classKey } from "@/lib/attendance/classes";
import { applyOverlay } from "@/lib/attendance/marks";

import { useAttendanceSync } from "./sync-provider";
import { useToday } from "./use-today";

/** What the server sends to an "Asistencia" screen. */
export type BoardData = {
  classes: AttendanceClass[];
  /** Day it was rendered, "YYYY-MM-DD" in Bogotá. */
  today: string;
  userId: string;
};

/**
 * The classes with the marks of this device over them, and the open one (`?clase=`).
 * Opening and closing a class changes only the address: it needs no signal.
 */
export function useBoard({ classes: loaded, today: rendered }: BoardData, path: string) {
  const { finals, pending } = useAttendanceSync();
  const today = useToday(rendered);
  const key = useSearchParams().get(CLASS_PARAM);
  const classes = useMemo(() => applyOverlay(loaded, { finals, pending }), [loaded, finals, pending]);
  const open = classes.find((item) => classKey(item) === key) ?? null;

  function show(href: string) {
    window.history.pushState(null, "", href);
    window.scrollTo(0, 0);
  }

  return {
    today,
    classes,
    open,
    /** The address names a class that is not among the loaded ones. */
    isMissing: key !== null && open === null,
    openClass: (ref: ClassRef) => show(classHref(path, ref)),
    closeClass: () => show(path),
  };
}
