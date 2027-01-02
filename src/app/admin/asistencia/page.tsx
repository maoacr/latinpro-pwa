import type { Metadata } from "next";
import { Suspense } from "react";

import { AdminAttendance } from "@/components/attendance/admin-attendance";
import { boardRange } from "@/lib/attendance/classes";
import { loadBoard } from "@/lib/attendance/data";
import { bogotaDate } from "@/lib/attendance/dates";
import { roleData } from "@/lib/auth/role-session";

import { AttendanceLoading } from "./skeleton";

export const metadata: Metadata = {
  title: "Asistencia",
  robots: { index: false },
};

async function Attendance() {
  return roleData("admin", async ({ supabase, userId }) => {
    const today = bogotaDate(new Date());
    return <AdminAttendance classes={await loadBoard(supabase, boardRange(today))} today={today} userId={userId} />;
  });
}

/**
 * Admin "Asistencia" ("Admin · … · asistencia"): every class of the week with its
 * attendance. `?clase=` opens one to check, correct or mark it.
 */
export default function AdminAttendancePage() {
  return (
    <Suspense fallback={<AttendanceLoading />}>
      <Attendance />
    </Suspense>
  );
}
