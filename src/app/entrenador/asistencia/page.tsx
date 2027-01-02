import type { Metadata } from "next";
import { Suspense } from "react";

import { CoachAttendance } from "@/components/attendance/coach-attendance";
import { boardRange } from "@/lib/attendance/classes";
import { loadBoard, loadCoachDays } from "@/lib/attendance/data";
import { bogotaDate } from "@/lib/attendance/dates";
import { roleData } from "@/lib/auth/role-session";

import { CoachAttendanceLoading } from "./skeleton";

export const metadata: Metadata = {
  title: "Asistencia",
  robots: { index: false },
};

async function Attendance() {
  return roleData("coach", async ({ supabase, userId }) => {
    const today = bogotaDate(new Date());
    const coachDays = await loadCoachDays(supabase);
    const classes = await loadBoard(supabase, boardRange(today, coachDays));
    return <CoachAttendance classes={classes} today={today} userId={userId} coachDays={coachDays} />;
  });
}

/**
 * Coach "Asistencia" ("Entrenador · … · asistencia"): her classes with their athletes, read
 * with her client. `?clase=` opens one. The page brings the classes of the coming days too,
 * because the service worker keeps it to mark without signal (ADR-0027).
 */
export default function CoachAttendancePage() {
  return (
    <Suspense fallback={<CoachAttendanceLoading />}>
      <Attendance />
    </Suspense>
  );
}
