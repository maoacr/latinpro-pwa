import { Suspense } from "react";

import { markNoticesReadAction } from "@/app/notificaciones/actions";
import { ListLoading } from "@/components/loading/screens";
import { roleData } from "@/lib/auth/role-session";
import type { AppRole } from "@/lib/auth/roles";
import { loadNotices } from "@/lib/notices/data";
import { agoLabel } from "@/lib/notices/notice";

import { DeviceCard } from "./device-card";
import { NoticeList } from "./notice-list";

async function Notices({ role }: { role: AppRole }) {
  const { notices, userId } = await roleData(role, async ({ supabase, userId }) => ({
    notices: await loadNotices(supabase, userId, role),
    userId,
  }));
  const now = new Date();
  return (
    <>
      <NoticeList
        notices={notices.map((notice) => ({ ...notice, ago: agoLabel(notice.createdAt, now) }))}
        markReadAction={markNoticesReadAction}
      />
      <DeviceCard role={role} userId={userId} />
    </>
  );
}

/** The notification center, one for the three roles (ADR-0039). */
export function NoticesPage({ role }: { role: AppRole }) {
  return (
    <Suspense fallback={<ListLoading />}>
      <Notices role={role} />
    </Suspense>
  );
}
