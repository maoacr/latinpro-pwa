import { Suspense } from "react";

import { markNoticesReadAction } from "@/app/notificaciones/actions";
import { AthleteListLoading } from "@/components/admin/athletes/athlete-list-states";
import { Toaster } from "@/components/ui/sonner";
import { roleSession } from "@/lib/auth/role-session";
import type { AppRole } from "@/lib/auth/roles";
import { loadNotices } from "@/lib/notices/data";
import { agoLabel } from "@/lib/notices/notice";

import { DeviceCard } from "./device-card";
import { NoticeList } from "./notice-list";

async function Notices({ role }: { role: AppRole }) {
  const session = await roleSession(role, { redirectAway: true });
  if (!session) return null;
  const notices = await loadNotices(session.supabase, session.userId, role);
  const now = new Date();
  return (
    <>
      <NoticeList
        notices={notices.map((notice) => ({ ...notice, ago: agoLabel(notice.createdAt, now) }))}
        markReadAction={markNoticesReadAction}
      />
      <DeviceCard role={role} userId={session.userId} />
    </>
  );
}

/** The notification center, one for the three roles (ADR-0039). */
export function NoticesPage({ role }: { role: AppRole }) {
  return (
    <>
      <Suspense fallback={<AthleteListLoading />}>
        <Notices role={role} />
      </Suspense>
      <Toaster position="top-center" />
    </>
  );
}
