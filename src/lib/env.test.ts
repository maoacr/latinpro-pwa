import { afterEach, describe, expect, it, vi } from "vitest";
import { getPublicEnv, getServerEnv } from "./env";

const validPublic = {
  NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
  NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon-key",
  NEXT_PUBLIC_SITE_URL: "http://localhost:3000",
};

const validServer = { SUPABASE_SERVICE_ROLE_KEY: "service-role-key" };

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("getPublicEnv", () => {
  it("returns the validated public variables", () => {
    expect(getPublicEnv(validPublic)).toEqual(validPublic);
  });

  it("treats NEXT_PUBLIC_SITE_URL as optional", () => {
    const rest: Record<string, string | undefined> = { ...validPublic };
    delete rest.NEXT_PUBLIC_SITE_URL;
    expect(getPublicEnv(rest)).toEqual(rest);
  });

  it.each(["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_ANON_KEY"])(
    "throws an error naming %s when it is missing",
    (name) => {
      const source: Record<string, string | undefined> = { ...validPublic };
      delete source[name];
      expect(() => getPublicEnv(source)).toThrow(
        `Missing environment variable ${name}`,
      );
    },
  );

  it.each(["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_ANON_KEY"])(
    "treats an empty %s as missing",
    (name) => {
      expect(() => getPublicEnv({ ...validPublic, [name]: "" })).toThrow(
        `Missing environment variable ${name}`,
      );
    },
  );

  it("rejects a NEXT_PUBLIC_SUPABASE_URL that is not a URL", () => {
    expect(() =>
      getPublicEnv({ ...validPublic, NEXT_PUBLIC_SUPABASE_URL: "not a url" }),
    ).toThrow("NEXT_PUBLIC_SUPABASE_URL");
  });

  it("never exposes the service role key", () => {
    const env = getPublicEnv({ ...validPublic, ...validServer });
    expect(env).not.toHaveProperty("SUPABASE_SERVICE_ROLE_KEY");
    expect(Object.values(env)).not.toContain(validServer.SUPABASE_SERVICE_ROLE_KEY);
  });

  it("reads process.env by default", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", validPublic.NEXT_PUBLIC_SUPABASE_URL);
    vi.stubEnv(
      "NEXT_PUBLIC_SUPABASE_ANON_KEY",
      validPublic.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    );
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", validServer.SUPABASE_SERVICE_ROLE_KEY);
    const env = getPublicEnv();
    expect(env.NEXT_PUBLIC_SUPABASE_URL).toBe(validPublic.NEXT_PUBLIC_SUPABASE_URL);
    expect(env).not.toHaveProperty("SUPABASE_SERVICE_ROLE_KEY");
  });
});

describe("getServerEnv", () => {
  it("returns the service role key", () => {
    expect(getServerEnv(validServer)).toEqual(validServer);
  });

  it("throws an error naming SUPABASE_SERVICE_ROLE_KEY when it is missing", () => {
    expect(() => getServerEnv({})).toThrow(
      "Missing environment variable SUPABASE_SERVICE_ROLE_KEY",
    );
  });

  it("treats an empty SUPABASE_SERVICE_ROLE_KEY as missing", () => {
    expect(() => getServerEnv({ SUPABASE_SERVICE_ROLE_KEY: "" })).toThrow(
      "Missing environment variable SUPABASE_SERVICE_ROLE_KEY",
    );
  });

  it("reads process.env lazily by default", () => {
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
    expect(() => getServerEnv()).toThrow("SUPABASE_SERVICE_ROLE_KEY");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", validServer.SUPABASE_SERVICE_ROLE_KEY);
    expect(getServerEnv().SUPABASE_SERVICE_ROLE_KEY).toBe(
      validServer.SUPABASE_SERVICE_ROLE_KEY,
    );
  });
});
