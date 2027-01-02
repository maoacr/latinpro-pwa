import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";

import type { Database } from "@/lib/supabase/database.types";

import { openLine } from "./line";

vi.mock("@/lib/supabase/client", () => ({ createClient: vi.fn() }));

const flush = () => new Promise((resolve) => setTimeout(resolve));

function fakeClient() {
  const order: string[] = [];
  let report: (status: string) => void = () => {};
  let signal: () => void = () => {};
  const channel = {
    on: (_type: string, _filter: unknown, listener: () => void) => ((signal = listener), channel),
    subscribe: (listener: (status: string) => void) => ((report = listener), order.push("join"), channel),
  };
  const client = {
    realtime: {
      setAuth: async () => void order.push("token"),
      disconnect: async () => void order.push("disconnect"),
    },
    channel: (topic: string, options: unknown) => (order.push(`${topic} ${JSON.stringify(options)}`), channel),
    removeChannel: async () => void order.push("leave"),
  };
  return {
    client: client as unknown as SupabaseClient<Database>,
    order,
    report: (status: string) => report(status),
    signal: () => signal(),
  };
}

const events = () => ({ signal: vi.fn(), ready: vi.fn(), lost: vi.fn() });

describe("openLine", () => {
  it("joins her private channel with her token, and says what happens in it", async () => {
    const { client, order, report, signal } = fakeClient();
    const on = events();
    const close = openLine("sofia", on, client);
    await flush();
    expect(order).toEqual(["token", 'notices:sofia {"config":{"private":true}}', "join"]);
    report("SUBSCRIBED");
    signal();
    report("CHANNEL_ERROR");
    expect([on.ready, on.signal, on.lost].map((call) => call.mock.calls.length)).toEqual([1, 1, 1]);

    close();
    report("CLOSED");
    await flush();
    expect(on.lost).toHaveBeenCalledOnce();
    expect(order.slice(-2)).toEqual(["leave", "disconnect"]);
  });

  it("opens the next one only when the one before is closed, and not one closed meanwhile", async () => {
    const { client, order } = fakeClient();
    openLine("sofia", events(), client)();
    openLine("sofia", events(), client);
    await flush();
    expect(order.filter((step) => step !== "token" && !step.startsWith("notices:"))).toEqual(["disconnect", "join"]);
  });
});
