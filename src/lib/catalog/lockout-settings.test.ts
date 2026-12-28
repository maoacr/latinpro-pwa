import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { lockoutConfig } from "@/lib/auth/lockout-config";

import {
  LOCKOUT_SETTING_KEYS,
  type LockoutSettingsClient,
  loadLockoutConfig,
  lockoutConfigFromSettings,
} from "./lockout-settings";

type Row = { key: string; value: unknown };

/** Minimal stand-in for the service-role client: from("settings").select().in(). */
function fakeClient(result: { data: Row[] | null; error: { message: string } | null }) {
  const calls: { table?: string; columns?: string; column?: string; values?: readonly string[] } =
    {};
  const client = {
    from(table: string) {
      calls.table = table;
      return {
        select(columns: string) {
          calls.columns = columns;
          return {
            in(column: string, values: readonly string[]) {
              calls.column = column;
              calls.values = values;
              return Promise.resolve(result);
            },
          };
        },
      };
    },
  } as unknown as LockoutSettingsClient;
  return { client, calls };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("lockoutConfigFromSettings (S6, ADR-0036)", () => {
  it("falls back to the lockout-config defaults when no setting exists", () => {
    expect(lockoutConfigFromSettings([])).toEqual(lockoutConfig);
  });

  it("overrides every value from the settings", () => {
    expect(
      lockoutConfigFromSettings([
        { key: "lockout_user_max", value: 3 },
        { key: "lockout_ip_max", value: 40 },
        { key: "lockout_window_minutes", value: 20 },
      ]),
    ).toEqual({ usernameMaxAttempts: 3, ipMaxAttempts: 40, windowMinutes: 20 });
  });

  it("overrides only the keys present and keeps defaults for the rest", () => {
    expect(lockoutConfigFromSettings([{ key: "lockout_ip_max", value: 25 }])).toEqual({
      ...lockoutConfig,
      ipMaxAttempts: 25,
    });
  });

  it("ignores invalid values (not a positive integer) and unrelated keys", () => {
    expect(
      lockoutConfigFromSettings([
        { key: "lockout_user_max", value: "7" },
        { key: "lockout_ip_max", value: 0 },
        { key: "lockout_window_minutes", value: 2.5 },
        { key: "payment_due_end_day", value: 5 },
      ]),
    ).toEqual(lockoutConfig);
  });
});

describe("loadLockoutConfig", () => {
  it("reads the three lockout keys from settings and applies them", async () => {
    const { client, calls } = fakeClient({
      data: [
        { key: "lockout_user_max", value: 4 },
        { key: "lockout_window_minutes", value: 10 },
      ],
      error: null,
    });

    await expect(loadLockoutConfig(client)).resolves.toEqual({
      usernameMaxAttempts: 4,
      ipMaxAttempts: lockoutConfig.ipMaxAttempts,
      windowMinutes: 10,
    });
    expect(calls).toEqual({
      table: "settings",
      columns: "key, value",
      column: "key",
      values: LOCKOUT_SETTING_KEYS,
    });
    expect(LOCKOUT_SETTING_KEYS).toEqual([
      "lockout_user_max",
      "lockout_ip_max",
      "lockout_window_minutes",
    ]);
  });

  it("falls back to the defaults when the settings rows are missing", async () => {
    const { client } = fakeClient({ data: [], error: null });
    await expect(loadLockoutConfig(client)).resolves.toEqual(lockoutConfig);
  });

  it("falls back to the defaults (and logs) when the query fails", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const { client } = fakeClient({ data: null, error: { message: "boom" } });

    await expect(loadLockoutConfig(client)).resolves.toEqual(lockoutConfig);
    expect(log).toHaveBeenCalledWith("lockout settings: boom; using defaults");
  });

  it("falls back to the defaults (and logs) when the client throws", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const client = {
      from() {
        throw new Error("fetch failed");
      },
    } as unknown as LockoutSettingsClient;

    await expect(loadLockoutConfig(client)).resolves.toEqual(lockoutConfig);
    expect(log).toHaveBeenCalledWith("lockout settings: fetch failed; using defaults");
  });
});
