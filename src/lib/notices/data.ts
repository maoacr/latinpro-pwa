import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import type { AppRole } from "@/lib/auth/roles";
import type { Database } from "@/lib/supabase/database.types";

import { type NoticeContent, noticeHref, noticeText, parseNotice } from "./notice";

/* Reads of the notification center (own rows only, RLS) and of the admin's history. */

type Client = SupabaseClient<Database>;

/** The center shows the last ones; older ones have nothing left to do. */
const CENTER_LIMIT = 50;

export type NoticeItem = { id: string; title: string; detail: string; href: string; createdAt: string; unread: boolean };

export async function loadNotices(client: Client, userId: string, role: AppRole): Promise<NoticeItem[]> {
  const { data, error } = await client
    .from("notices")
    .select("id, kind, data, created_at, read_at")
    .eq("profile_id", userId)
    .order("created_at", { ascending: false })
    .order("id")
    .limit(CENTER_LIMIT);
  if (error) throw new Error(`notices: ${error.code}`);
  return data.flatMap((row) => {
    const notice = parseNotice(row);
    if (!notice) return [];
    return {
      id: row.id,
      ...noticeText(notice, role),
      href: noticeHref(notice, role),
      createdAt: row.created_at,
      unread: row.read_at === null,
    };
  });
}

export async function countUnread(client: Client, userId: string): Promise<number> {
  const { count, error } = await client
    .from("notices")
    .select("id", { count: "exact", head: true })
    .eq("profile_id", userId)
    .is("read_at", null);
  if (error) throw new Error(`notices: ${error.code}`);
  return count ?? 0;
}

/* -- Admin › Recordatorios enviados (ADR-0036) ------------------------------------------- */

export type ReminderKind = "payment_due" | "class_reminder";
export type ReminderStatus = Database["public"]["Enums"]["notice_push_status"];

export type SentReminder = {
  id: string;
  athleteName: string;
  content: NoticeContent;
  at: string;
  status: ReminderStatus;
};

const reminderSchema = z.array(
  z.object({
    id: z.uuid(),
    athleteName: z.string(),
    data: z.unknown(),
    at: z.string(),
    status: z.enum(["pending", "sending", "sent", "no_device", "failed", "skipped"]),
  }),
);

export const REMINDERS_PAGE = 50;

/** One page of the history, last first, and whether there are more. */
export async function loadSentReminders(
  client: Client,
  kind: ReminderKind,
  page: number,
): Promise<{ reminders: SentReminder[]; hasMore: boolean }> {
  const { data, error } = await client.rpc("sent_reminders", {
    p_kind: kind,
    p_limit: REMINDERS_PAGE + 1,
    p_offset: (page - 1) * REMINDERS_PAGE,
  });
  if (error) throw new Error(`sent_reminders: ${error.code}`);
  const rows = reminderSchema.parse(data);
  return {
    hasMore: rows.length > REMINDERS_PAGE,
    reminders: rows.slice(0, REMINDERS_PAGE).flatMap(({ data: facts, ...row }) => {
      const content = parseNotice({ kind, data: facts });
      return content ? { ...row, content } : [];
    }),
  };
}
