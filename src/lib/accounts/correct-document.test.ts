import type { SupabaseClient } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import type { Database } from "@/lib/supabase/database.types";

import { correctDocument } from "./correct-document";
import { documentText, parseDocument } from "./document";
import { IDENTITY_MESSAGES } from "./identity-schema";

const ID = "22222222-2222-4222-8222-222222222222";
const NUMBER = "1072345679";
const values = { docType: "TI", docNumber: NUMBER };

let logged: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  logged = vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

function setup(answer: { data?: unknown; error?: object }) {
  const rpc = vi.fn(async () => ({ data: null, error: null, ...answer }));
  return { rpc, session: { rpc } as unknown as SupabaseClient<Database> };
}

describe("parseDocument (L83, L86)", () => {
  it("takes the document of the registration, without spaces around the number", () => {
    expect(parseDocument("athlete", { docType: "RC", docNumber: ` ${NUMBER} ` }).data).toEqual({
      docType: "RC",
      docNumber: NUMBER,
    });
  });

  it.each(["coach", "admin"] as const)("gives %s no RC", (role) => {
    expect(parseDocument(role, { docType: "RC", docNumber: NUMBER }).success).toBe(false);
    expect(parseDocument(role, { docType: "CC", docNumber: NUMBER }).success).toBe(true);
  });

  it("reads like the document of the profile", () => {
    expect(documentText({ docType: "TI", docNumber: NUMBER })).toBe(`Tarjeta de identidad · ${NUMBER}`);
  });
});

describe("correctDocument (ADR-0007, L86)", () => {
  it("changes everything in one call to the database", async () => {
    const { rpc, session } = setup({ data: { status: "saved" } });
    expect(await correctDocument(session, "athlete", ID, values)).toEqual({ status: "saved" });
    expect(rpc).toHaveBeenCalledExactlyOnceWith("correct_document", {
      p_profile_id: ID,
      p_doc_type: "TI",
      p_doc_number: NUMBER,
    });
  });

  it("refuses what the form refuses, without asking the database", async () => {
    const { rpc, session } = setup({});
    expect(await correctDocument(session, "athlete", ID, { docType: "TI", docNumber: "12.345" })).toEqual({
      status: "invalid",
      fieldErrors: { docNumber: IDENTITY_MESSAGES.docNumberDigits },
    });
    expect(await correctDocument(session, "coach", ID, { docType: "RC", docNumber: NUMBER })).toEqual({
      status: "invalid",
      fieldErrors: { docType: IDENTITY_MESSAGES.docTypeRequired },
    });
    expect(await correctDocument(session, "athlete", "x", values)).toEqual({ status: "not-found" });
    expect(rpc).not.toHaveBeenCalled();
  });

  it.each([
    [{ data: { status: "duplicate" } }, "duplicate"],
    [{ data: { status: "not_found" } }, "not-found"],
    [{ error: { code: "42501", message: "correct_document: only an active admin" } }, "forbidden"],
    [{ data: { status: "other" } }, "error"],
  ])("answers %j", async (answer, status) => {
    expect(await correctDocument(setup(answer).session, "athlete", ID, values)).toEqual({ status });
  });

  it("never logs the number, even when the error quotes it", async () => {
    const error = { code: "23514", message: `falla con ${NUMBER}`, details: `Failing row contains (${NUMBER})` };
    expect(await correctDocument(setup({ error }).session, "athlete", ID, values)).toEqual({ status: "error" });
    expect(logged).toHaveBeenCalledExactlyOnceWith("correctDocument: 23514");
  });
});
