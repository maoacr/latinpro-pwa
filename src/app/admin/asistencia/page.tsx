import type { Metadata } from "next";
import { Suspense } from "react";

import { AthleteListLoading } from "@/components/admin/athletes/athlete-list-states";
import { AdminAttendance } from "@/components/attendance/admin-attendance";
import { boardRange } from "@/lib/attendance/classes";
import { loadBoard } from "@/lib/attendance/data";
import { bogotaDate } from "@/lib/attendance/dates";
import { roleSession } from "@/lib/auth/role-session";

export const metadata: Metadata = {
  title: "Asistencia",
  robots: { index: false },
};

async function Attendance() {
  const session = await roleSession("admin", { redirectAway: true });
  if (!session) return null;
  const today = bogotaDate(new Date());
  const classes = await loadBoard(session.supabase, boardRange(today));
  return <AdminAttendance classes={classes} today={today} userId={session.userId} />;
}

/**
 * Admin "Asistencia" ("Admin · … · asistencia"): every class of the week with its
 * attendance. `?clase=` opens one to check, correct or mark it.
 */
export default function AdminAttendancePage() {
  return (
    <Suspense fallback={<AthleteListLoading />}>
      <Attendance />
    </Suspense>
  );
}
