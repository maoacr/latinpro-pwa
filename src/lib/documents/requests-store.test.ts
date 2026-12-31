// @vitest-environment node
import type { SupabaseClient } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import type { Database } from "@/lib/supabase/database.types";

import { loadChecklist } from "./data";
import { listRequestedDocuments, saveRequestedDocument, switchRequestedDocument } from "./requests-store";

const ID = "11111111-1111-4111-8111-111111111111";
const rpc = vi.fn();
const session = { rpc } as unknown as SupabaseClient<Database>;

beforeEach(() => {
  rpc.mockReset();
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

describe("saveRequestedDocument", () => {
  const add = (name = "  Certificado   médico ") =>
    saveRequestedDocument(session, { audience: "athlete", requestId: null, name });

  it("adds it to the list of its audience", async () => {
    rpc.mockResolvedValue({ data: { status: "saved" }, error: null });
    expect(await add()).toEqual({ status: "saved" });
    expect(rpc).toHaveBeenCalledExactlyOnceWith("save_requested_document", {
      p_id: null, p_audience: "athlete", p_name: "Certificado médico",
    });
  });

  it.each([
    [{ data: { status: "exists", active: true }, error: null }, "exists"],
    [{ data: { status: "exists", active: false }, error: null }, "switched-off"],
    [{ data: { status: "not_found" }, error: null }, "not-found"],
    [{ data: null, error: { code: "42501" } }, "forbidden"],
    [{ data: null, error: { code: "23514" } }, "error"],
  ])("answers %j", async (answer, status) => {
    rpc.mockResolvedValue(answer);
    expect(await add()).toEqual({ status });
  });

  it("does not ask the database for a name or an id that cannot be", async () => {
    expect(await add("  ")).toEqual({ status: "invalid" });
    expect(await saveRequestedDocument(session, { audience: "coach", requestId: "x", name: "Hoja" })).toEqual({ status: "not-found" });
    expect(rpc).not.toHaveBeenCalled();
  });
});

describe("switchRequestedDocument", () => {
  it.each([
    [{ data: true, error: null }, "saved"],
    [{ data: false, error: null }, "not-found"],
    [{ data: null, error: { code: "42501" } }, "forbidden"],
  ])("answers %j", async (answer, status) => {
    rpc.mockResolvedValue(answer);
    expect(await switchRequestedDocument(session, ID, false)).toEqual({ status });
    expect(rpc).toHaveBeenCalledExactlyOnceWith("set_requested_document_active", { p_id: ID, p_active: false });
  });
});

it("a list that cannot be read is an error, not an empty list", async () => {
  rpc.mockResolvedValue({ data: null, error: { code: "57014" } });
  await expect(listRequestedDocuments(session, "coach")).rejects.toThrow("57014");
});

describe("loadChecklist", () => {
  const file = (request: string, name: string, by: string) => ({
    id: `f-${request}`, request_id: request, mime_type: "application/pdf", size_bytes: 10,
    uploaded_at: "2026-12-30T15:00:00Z", uploaded_by: by, requested_documents: { name },
  });
  const client = (files: unknown[], requests: unknown[]) =>
    ({
      from: (table: string) => ({
        select: () => ({ eq: async () => ({ data: table === "documents" ? files : requests, error: null }) }),
      }),
    }) as unknown as SupabaseClient<Database>;

  it("puts the pending ones first, then the delivered ones, and last the files no longer asked", async () => {
    const items = await loadChecklist(
      client(
        [file("b", "Carnet", ID), file("d", "Viejo", "admin")],
        [
          { id: "a", name: "Autorización", active: true },
          { id: "b", name: "Carnet", active: true },
          { id: "c", name: "Ámbito", active: true },
          { id: "d", name: "Viejo", active: false },
          { id: "e", name: "Nunca entregado", active: false },
        ],
      ),
      "athlete",
      ID,
    );
    expect(items.map(({ name, requested, document }) => [name, requested, document?.byAcademy ?? null])).toEqual([
      ["Ámbito", true, null],
      ["Autorización", true, null],
      ["Carnet", true, false],
      ["Viejo", false, true],
    ]);
  });
});
