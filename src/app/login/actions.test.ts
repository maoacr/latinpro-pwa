import { afterEach, describe, expect, it, vi } from "vitest";

import { login } from "@/app/login/actions";

describe("login placeholder action (S10)", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each([
    ["missing fields", {}],
    ["empty username", { username: "", password: "1234567890" }],
    ["empty password", { username: "mariagomezp", password: "" }],
    ["whitespace-only username", { username: "   ", password: "1234567890" }],
    ["whitespace-only password", { username: "mariagomezp", password: "  \t " }],
    ["non-string values", { username: 42, password: ["x"] }],
    ["not an object", "mariagomezp:1234567890"],
    ["null", null],
  ])("rejects %s as invalid", async (_case, input) => {
    await expect(login(input)).resolves.toEqual({ status: "invalid" });
  });

  it("reports the service as unavailable for well-formed input until auth is wired", async () => {
    await expect(
      login({ username: "  mariagomezp ", password: " 1234567890 " }),
    ).resolves.toEqual({ status: "unavailable" });
  });

  it("never logs the password", async () => {
    const spies = (["log", "info", "warn", "error", "debug"] as const).map(
      (method) => vi.spyOn(console, method).mockImplementation(() => {}),
    );
    await login({ username: "mariagomezp", password: "SECRET-1234567890" });
    await login({ username: "", password: "SECRET-1234567890" });

    for (const spy of spies) {
      for (const call of spy.mock.calls) {
        expect(JSON.stringify(call)).not.toContain("SECRET-1234567890");
      }
    }
  });
});
