import type { SupabaseClient } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import type { Database } from "@/lib/supabase/database.types";

import { NO_LOCK, failuresText, lockText, lockedCountText, networksText, openTime } from "./account-lock";
import { loadAccountLock, loadLockedAccounts, unlockAccount } from "./account-locks-data";

const ID = "22222222-2222-4222-8222-222222222222";
const UNTIL = "2027-01-10T21:32:00+00:00";

function setup(answer: { data?: unknown; error?: object }) {
  const rpc = vi.fn(async () => ({ data: null, error: null, ...answer }));
  return { rpc, session: { rpc } as unknown as SupabaseClient<Database> };
}

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

describe("words of the locks (L97)", () => {
  it("says the hour of Bogotá, rounded up so that it is already open", () => {
    expect(openTime(UNTIL)).toBe("16:32");
    expect(openTime("2027-01-10T21:31:00.001Z")).toBe("16:32");
    expect(openTime("2027-01-11T04:59:30Z")).toBe("00:00");
  });

  it("names the account before the network", () => {
    expect(lockText({ account: null, network: null })).toBe(NO_LOCK);
    expect(lockText({ account: { failures: 5, until: UNTIL }, network: { until: UNTIL } })).toBe("Cuenta bloqueada hasta las 16:32");
    expect(lockText({ account: null, network: { until: UNTIL } })).toBe("Red bloqueada hasta las 16:32");
  });

  it("counts in singular and plural", () => {
    expect([failuresText(1), failuresText(6)]).toEqual(["1 intento fallido", "6 intentos fallidos"]);
    expect([lockedCountText(1), lockedCountText(2)]).toEqual([
      "1 cuenta bloqueada por intentos fallidos.",
      "2 cuentas bloqueadas por intentos fallidos.",
    ]);
    expect(networksText({ count: 0, until: null })).toBeNull();
    expect(networksText({ count: 1, until: UNTIL })).toBe("1 red bloqueada hasta las 16:32");
    expect(networksText({ count: 2, until: UNTIL })).toBe("2 redes bloqueadas hasta las 16:32");
  });
});

describe("reading the locks with the session of the admin", () => {
  it("reads one person and everybody", async () => {
    const lock = { account: { failures: 6, until: UNTIL }, network: null };
    const one = setup({ data: lock });
    expect(await loadAccountLock(one.session, ID)).toEqual(lock);
    expect(one.rpc).toHaveBeenCalledExactlyOnceWith("account_lock", { p_profile_id: ID });

    const locked = {
      accounts: [{ id: ID, role: "coach", name: "Ana Moreno", failures: 5, until: UNTIL }],
      networks: { count: 1, until: UNTIL },
    };
    expect(await loadLockedAccounts(setup({ data: locked }).session)).toEqual(locked);
  });

  it("throws only the code when it cannot be read", async () => {
    await expect(loadAccountLock(setup({ error: { code: "42501" } }).session, ID)).rejects.toThrow("account_lock: 42501");
    await expect(loadLockedAccounts(setup({ error: { code: "42501" } }).session)).rejects.toThrow("locked_accounts: 42501");
  });
});

describe("unlockAccount", () => {
  it.each([
    [{ data: { status: "saved" } }, "saved"],
    [{ data: { status: "open" } }, "open"],
    [{ data: { status: "not_found" } }, "not-found"],
    [{ error: { code: "42501" } }, "forbidden"],
    [{ error: { code: "57014" } }, "error"],
  ])("answers %j", async (answer, status) => {
    const { rpc, session } = setup(answer);
    expect(await unlockAccount(session, ID)).toEqual({ status });
    expect(rpc).toHaveBeenCalledExactlyOnceWith("unlock_account", { p_profile_id: ID });
  });

  it("asks nothing to the database with an id that is not one", async () => {
    const { rpc, session } = setup({});
    expect(await unlockAccount(session, "x")).toEqual({ status: "not-found" });
    expect(rpc).not.toHaveBeenCalled();
  });
});
