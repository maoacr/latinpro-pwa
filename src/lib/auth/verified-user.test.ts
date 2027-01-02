// @vitest-environment node
import { describe, expect, it, vi } from "vitest";

import { claimedUserId, onceVerified } from "./verified-user";

const token = (payload: unknown) => `h.${Buffer.from(JSON.stringify(payload)).toString("base64url")}.s`;
type Client = Parameters<typeof onceVerified>[0];
const clientOf = (getUser: () => Promise<unknown>) => ({ auth: { getUser } }) as unknown as Client;
const signedInAs = (id: string | null) => clientOf(async () => ({ data: { user: id ? { id } : null } }));

describe("claimedUserId", () => {
  it("reads who the token says, and nobody from anything else", () => {
    expect(claimedUserId(token({ sub: "sofia" }))).toBe("sofia");
    for (const broken of [undefined, "", "abc", "a.b.c", token({}), token({ sub: 1 }), token({ sub: "" }), token(null)]) {
      expect(claimedUserId(broken)).toBeNull();
    }
  });
});

describe("onceVerified", () => {
  it("gives what was read only when Supabase Auth says it is her", async () => {
    expect(await onceVerified(signedInAs("sofia"), "sofia", Promise.resolve("data"))).toEqual({ userId: "sofia", data: "data" });
    expect(await onceVerified(signedInAs(null), "sofia", Promise.resolve("data"))).toBeNull();
    expect(await onceVerified(signedInAs("mateo"), "sofia", Promise.resolve("data"))).toBeNull();
  });

  it("waits for the check even when the data arrives first", async () => {
    let check: (answer: unknown) => void = () => {};
    const done = vi.fn();
    const answer = onceVerified(clientOf(() => new Promise((resolve) => (check = resolve))), "sofia", Promise.resolve("data")).then(done);
    await new Promise((resolve) => setTimeout(resolve, 5));
    expect(done).not.toHaveBeenCalled();
    check({ data: { user: null } });
    await answer;
    expect(done).toHaveBeenCalledWith(null);
  });

  it("a failed read is an error only for who is signed in", async () => {
    const failed = () => Promise.reject(new Error("profiles: 500"));
    await expect(onceVerified(signedInAs("sofia"), "sofia", failed())).rejects.toThrow("profiles: 500");
    expect(await onceVerified(signedInAs(null), "sofia", failed())).toBeNull();
  });
});
