import type { RealtimeChannel, SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/client";

import { bellMark } from "./mark";

/*
 * What the open app asks Supabase by itself, with her session and RLS (ADR-0039): her channel of
 * Realtime, and what the bell should say. Loaded apart, once the screen is there, because it
 * brings the Supabase client with it.
 */

type Client = SupabaseClient<Database>;

export type LineEvents = {
  /** Something changed in her notices. */
  signal(): void;
  /** Connected, also after losing the connection: what came before has to be looked for. */
  ready(): void;
  lost(): void;
};

/** One channel at a time: the client gives back the one that is closing when asked for it again. */
let closing: Promise<unknown> = Promise.resolve();

/** Opens her channel; returns how to close it, with the connection. */
export function openLine(userId: string, on: LineEvents, client: Client = createClient()): () => void {
  let channel: RealtimeChannel | null = null;
  let isClosed = false;

  void closing.then(async () => {
    // A private channel is joined with her token.
    await client.realtime.setAuth().catch(() => {});
    if (isClosed) return;
    channel = client
      .channel(`notices:${userId}`, { config: { private: true } })
      .on("broadcast", { event: "changed" }, () => on.signal())
      .subscribe((status) => {
        if (isClosed) return;
        if (status === "SUBSCRIBED") on.ready();
        else on.lost();
      });
  });

  return () => {
    if (isClosed) return;
    isClosed = true;
    closing = closing.then(async () => {
      if (channel) await client.removeChannel(channel).catch(() => {});
      await client.realtime.disconnect();
    });
  };
}

/** What the bell should say now, or null when it could not be asked. */
export async function readMark(userId: string, client: Client = createClient()): Promise<string | null> {
  const { data, count, error } = await client
    .from("notices")
    .select("id", { count: "exact" })
    .eq("profile_id", userId)
    .is("read_at", null)
    .order("created_at", { ascending: false })
    .order("id")
    .limit(1);
  return error ? null : bellMark(count, data[0]?.id);
}
