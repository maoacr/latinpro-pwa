import { expect, it } from "vitest";

import { fetchOnboardingState } from "./state";

type Client = Parameters<typeof fetchOnboardingState>[0];
type Row = { authorized: boolean | null; answered_by: string; postponed?: boolean };

function clientWith(image: { data?: Row[]; error?: { code: string } }, change: { postponed_at: string | null } | null = null) {
  const table = { data: [], error: null };
  const queryOf = (name: string) => {
    const query = Object.assign(Promise.resolve(table), {
      select: () => query,
      eq: () => query,
      limit: () => query,
      maybeSingle: async () => ({ data: name === "guardian_changes" ? change : null, error: null }),
    });
    return query;
  };
  return {
    rpc: async (name: string) =>
      name === "image_use_state" ? { data: null, error: null, ...image } : { data: true, error: null },
    from: queryOf,
  } as unknown as Client;
}

const pending = async (data: Row[]) => (await fetchOnboardingState(clientWith({ data }), "me")).imagePending;

it("asks about the photos while nobody has answered (ADR-0040)", async () => {
  expect(await pending([{ authorized: null, answered_by: "guardian" }])).toBe(true);
  expect(await pending([{ authorized: false, answered_by: "guardian" }])).toBe(false);
  expect(await pending([{ authorized: true, answered_by: "athlete" }])).toBe(false);
});

it("does not ask without a published text, while the academy has to correct her mark, or once she left it for later", async () => {
  expect(await pending([])).toBe(false);
  expect(await pending([{ authorized: null, answered_by: "academy" }])).toBe(false);
  expect(await pending([{ authorized: null, answered_by: "guardian", postponed: true }])).toBe(false);
});

it("another main guardian who has to accept opens the app on it, until it is left for later (L102)", async () => {
  const change = async (row: { postponed_at: string | null } | null) =>
    (await fetchOnboardingState(clientWith({ data: [] }, row), "me")).guardianChange;
  expect(await change(null)).toBeNull();
  expect(await change({ postponed_at: null })).toBe("ask");
  expect(await change({ postponed_at: "2027-01-03T15:32:00Z" })).toBe("later");
});

it("fails closed, with the code only", async () => {
  await expect(fetchOnboardingState(clientWith({ error: { code: "42501" } }), "me")).rejects.toThrow(/^image_use_state: 42501$/);
});
