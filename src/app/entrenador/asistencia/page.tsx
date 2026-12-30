import type { Metadata } from "next";
import { Suspense } from "react";

import { AthleteListLoading } from "@/components/admin/athletes/athlete-list-states";
import { CoachAttendance } from "@/components/attendance/coach-attendance";
import { boardRange } from "@/lib/attendance/classes";
import { loadBoard, loadCoachDays } from "@/lib/attendance/data";
import { bogotaDate } from "@/lib/attendance/dates";
import { roleSession } from "@/lib/auth/role-session";

export const metadata: Metadata = {
  title: "Asistencia",
  robots: { index: false },
};

async function Attendance() {
  const session = await roleSession("coach", { redirectAway: true });
  if (!session) return null;
  const today = bogotaDate(new Date());
  const coachDays = await loadCoachDays(session.supabase);
  const classes = await loadBoard(session.supabase, boardRange(today, coachDays));
  return <CoachAttendance classes={classes} today={today} userId={session.userId} coachDays={coachDays} />;
}

/**
 * Coach "Asistencia" ("Entrenador · … · asistencia"): her classes with their athletes, read
 * with her client. `?clase=` opens one. The page brings the classes of the coming days too,
 * because the service worker keeps it to mark without signal (ADR-0027).
 */
export default function CoachAttendancePage() {
  return (
    <Suspense fallback={<AthleteListLoading />}>
      <Attendance />
    </Suspense>
  );
}
