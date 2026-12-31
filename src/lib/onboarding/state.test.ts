import { expect, it } from "vitest";

import { fetchOnboardingState } from "./state";

type Client = Parameters<typeof fetchOnboardingState>[0];
type Row = { authorized: boolean | null; answered_by: string };

function clientWith(image: { data?: Row[]; error?: { code: string } }) {
  const table = { data: [], error: null };
  const query = Object.assign(Promise.resolve(table), {
    select: () => query,
    eq: () => query,
    limit: () => query,
    maybeSingle: async () => ({ data: null, error: null }),
  });
  return {
    rpc: async (name: string) =>
      name === "image_use_state" ? { data: null, error: null, ...image } : { data: true, error: null },
    from: () => query,
  } as unknown as Client;
}

const pending = async (data: Row[], postponedBy?: string) =>
  (await fetchOnboardingState(clientWith({ data }), "me", postponedBy)).imagePending;

it("asks about the photos while nobody has answered (ADR-0040)", async () => {
  expect(await pending([{ authorized: null, answered_by: "guardian" }])).toBe(true);
  expect(await pending([{ authorized: false, answered_by: "guardian" }])).toBe(false);
  expect(await pending([{ authorized: true, answered_by: "athlete" }])).toBe(false);
});

it("does not ask without a published text, while the academy has to correct her mark, or if she postponed it", async () => {
  expect(await pending([])).toBe(false);
  expect(await pending([{ authorized: null, answered_by: "academy" }])).toBe(false);
  expect(await pending([{ authorized: null, answered_by: "guardian" }], "me")).toBe(false);
  expect(await pending([{ authorized: null, answered_by: "guardian" }], "her sister")).toBe(true);
});

it("fails closed, with the code only", async () => {
  await expect(fetchOnboardingState(clientWith({ error: { code: "42501" } }), "me")).rejects.toThrow(/^image_use_state: 42501$/);
});
