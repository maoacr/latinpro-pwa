import { describe, expect, it } from "vitest";

import { checkDbUrl } from "./check-db-url-lib";

const SESSION_URL = "postgresql://postgres.abcd1234:s3cret@aws-0-us-east-1.pooler.supabase.com:5432/postgres";
const WRONG_POOLER = "SUPABASE_DB_URL debe ser la URL de Session pooler, con el puerto 5432.";

describe("check-db-url (what the migrations workflow may push to)", () => {
  it("accepts the Session Pooler URL and tells which project it is", () => {
    expect(checkDbUrl(SESSION_URL)).toEqual({ ok: true, projectRef: "abcd1234", password: "s3cret" });
  });

  it.each([
    ["the transaction pooler", SESSION_URL.replace(":5432", ":6543")],
    ["the direct connection", "postgresql://postgres:s3cret@db.abcd1234.supabase.co:5432/postgres"],
    ["another host", SESSION_URL.replace("pooler.supabase.com", "example.com")],
    ["a host that only looks like the pooler", SESSION_URL.replace("aws-0-us-east-1.pooler", "pooler")],
  ])("refuses %s", (_case, url) => {
    expect(checkDbUrl(url)).toEqual({ ok: false, error: WRONG_POOLER });
  });

  it("refuses a missing or broken secret", () => {
    expect(checkDbUrl(undefined)).toMatchObject({ ok: false, error: expect.stringContaining("Falta el secreto") });
    expect(checkDbUrl("")).toMatchObject({ ok: false, error: expect.stringContaining("Falta el secreto") });
    expect(checkDbUrl("not a url")).toMatchObject({ ok: false, error: expect.stringContaining("no es una URL") });
  });

  it("refuses the URL copied without its password", () => {
    const error = "SUPABASE_DB_URL no tiene la contraseña de la base.";
    expect(checkDbUrl(SESSION_URL.replace("s3cret", "[YOUR-PASSWORD]"))).toEqual({ ok: false, error });
    expect(checkDbUrl(SESSION_URL.replace(":s3cret", ""))).toEqual({ ok: false, error });
  });

  it("never repeats the URL or the password in an error", () => {
    const check = checkDbUrl(SESSION_URL.replace(":5432", ":6543"));
    expect(JSON.stringify(check)).not.toContain("s3cret");
  });
});
