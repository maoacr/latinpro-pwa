import type { Metadata } from "next";

import { AppShell } from "@/components/app-shell/app-shell";
import { AttendanceSyncProvider } from "@/components/attendance/sync-provider";
import { ADMIN_ATTENDANCE_PATH } from "@/lib/attendance/classes";

export const metadata: Metadata = {
  title: "Inicio",
  robots: { index: false },
};

/** Private area of the admin role (S4). Protected by `src/proxy.ts` and the shell. */
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <AttendanceSyncProvider keptPath={ADMIN_ATTENDANCE_PATH}>
      <AppShell role="admin">{children}</AppShell>
    </AttendanceSyncProvider>
  );
}
