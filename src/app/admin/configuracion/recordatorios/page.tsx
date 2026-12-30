import type { Metadata } from "next";
import { io } from "next/cache";
import { Suspense } from "react";

import { AthleteListLoading } from "@/components/admin/athletes/athlete-list-states";
import { SentReminders } from "@/components/admin/settings/sent-reminders";
import { loadSentReminders } from "@/lib/notices/data";
import { parseReminderParams } from "@/lib/notices/reminders";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Recordatorios",
  robots: { index: false },
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

async function Reminders({ searchParams }: { searchParams: SearchParams }) {
  const { kind, page } = parseReminderParams(await searchParams);
  await io();
  const { reminders, hasMore } = await loadSentReminders(await createClient(), kind, page);
  return <SentReminders kind={kind} page={page} reminders={reminders} hasMore={hasMore} />;
}

/** "Admin · movil|tablet|escritorio · recordatorios" (ADR-0036): sent_reminders() checks the role. */
export default function RemindersPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<AthleteListLoading />}>
      <Reminders searchParams={searchParams} />
    </Suspense>
  );
}
