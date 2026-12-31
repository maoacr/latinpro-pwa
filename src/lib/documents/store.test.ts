// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { lightenFile } = vi.hoisted(() => ({ lightenFile: vi.fn() }));
vi.mock("@/lib/files/lighten", () => ({ lightenFile }));

import type { AccountClients } from "@/lib/accounts/provision-account";

import { deleteDocument, deleteDocumentsOf, deleteEveryDocument, deleteLeftoverFiles, saveDocument } from "./store";

const ID = "11111111-1111-4111-8111-111111111111";
const DOCUMENT = "33333333-3333-4333-8333-333333333333";
const REQUEST = "44444444-4444-4444-8444-444444444444";
const INBOX_PATH = `${ID}/22222222-2222-4222-8222-222222222222.pdf`;
const KEPT = new RegExp(`^${ID}/[0-9a-f-]{36}\\.pdf$`);
const input = { inboxPath: INBOX_PATH, requestId: REQUEST, replace: false };

const bucket = () => ({ download: vi.fn(), upload: vi.fn(), remove: vi.fn() });
let buckets: Record<"document-inbox" | "documents", ReturnType<typeof bucket>>;
const rpc = vi.fn();
const limit = vi.fn();
let clients: AccountClients;

beforeEach(() => {
  buckets = { "document-inbox": bucket(), documents: bucket() };
  for (const each of Object.values(buckets)) each.remove.mockResolvedValue({ error: null });
  buckets["document-inbox"].download.mockResolvedValue({ data: new Blob(["%PDF-1.7 original"]), error: null });
  buckets.documents.upload.mockResolvedValue({ error: null });
  lightenFile.mockReset().mockResolvedValue({ kind: "pdf", bytes: new Uint8Array([1, 2, 3]) });
  rpc.mockReset().mockResolvedValue({ data: { status: "saved", replaced: null }, error: null });
  limit.mockReset().mockResolvedValue({ data: { value: 10 * 1024 * 1024 }, error: null });
  const storage = { from: (name: keyof typeof buckets) => buckets[name] };
  const session = { rpc, from: () => ({ select: () => ({ eq: () => ({ maybeSingle: limit }) }) }) };
  clients = { session, admin: { storage, rpc } } as unknown as AccountClients;
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

describe("saveDocument", () => {
  it("keeps the lighter file, links it with her session and empties the inbox", async () => {
    expect(await saveDocument(clients, ID, input)).toEqual({ status: "saved" });
    const [path, bytes, options] = buckets.documents.upload.mock.calls[0];
    expect(path).toMatch(KEPT);
    expect(bytes).toEqual(new Uint8Array([1, 2, 3]));
    expect(options).toEqual({ contentType: "application/pdf", cacheControl: "0", upsert: false });
    expect(rpc).toHaveBeenCalledExactlyOnceWith("save_document", {
      p_owner_id: ID, p_request_id: REQUEST, p_path: path, p_replace: false,
    });
    expect(buckets.documents.remove).not.toHaveBeenCalled();
    expect(buckets["document-inbox"].remove).toHaveBeenCalledExactlyOnceWith([INBOX_PATH]);
  });

  it("deletes the replaced file, only after the new one is linked", async () => {
    rpc.mockResolvedValue({ data: { status: "saved", replaced: `${ID}/old.pdf` }, error: null });
    expect(await saveDocument(clients, ID, { ...input, replace: true })).toEqual({ status: "saved" });
    expect(buckets.documents.remove).toHaveBeenCalledExactlyOnceWith([`${ID}/old.pdf`]);
    expect(rpc.mock.invocationCallOrder[0]).toBeLessThan(buckets.documents.remove.mock.invocationCallOrder[0]);
  });

  it.each([
    ["exists", { data: { status: "exists" }, error: null }],
    ["not-requested", { data: { status: "not_requested" }, error: null }],
    ["not-found", { data: { status: "not_found" }, error: null }],
    ["forbidden", { data: null, error: { code: "42501" } }],
    ["error", { data: null, error: { code: "23514" } }],
  ])("leaves nothing behind when the database answers %s", async (status, answer) => {
    rpc.mockResolvedValue(answer);
    expect(await saveDocument(clients, ID, input)).toEqual({ status });
    expect(buckets.documents.remove).toHaveBeenCalledExactlyOnceWith([buckets.documents.upload.mock.calls[0][0]]);
    expect(buckets["document-inbox"].remove).toHaveBeenCalledOnce();
  });

  it.each([
    ["is not what it says", null],
    ["is a PNG, which our screen never sends", { kind: "png", bytes: new Uint8Array([1]) }],
  ])("refuses a file that %s", async (_name, file) => {
    lightenFile.mockResolvedValue(file);
    expect(await saveDocument(clients, ID, input)).toEqual({ status: "invalid" });
    expect(buckets.documents.upload).not.toHaveBeenCalled();
    expect(buckets["document-inbox"].remove).toHaveBeenCalledOnce();
  });

  it("refuses one over the limit of the admin before reading it", async () => {
    limit.mockResolvedValue({ data: { value: 5 }, error: null });
    expect(await saveDocument(clients, ID, input)).toEqual({ status: "too-large" });
    expect(lightenFile).not.toHaveBeenCalled();
  });

  it("keeps the previous file when the new one does not get saved", async () => {
    const replacing = { ...input, replace: true };
    buckets["document-inbox"].download.mockResolvedValueOnce({ data: null, error: { name: "StorageApiError" } });
    expect(await saveDocument(clients, ID, replacing)).toEqual({ status: "error" });
    buckets.documents.upload.mockResolvedValueOnce({ error: { name: "StorageApiError" } });
    expect(await saveDocument(clients, ID, replacing)).toEqual({ status: "error" });
    expect(rpc).not.toHaveBeenCalled();
    expect(buckets.documents.remove).not.toHaveBeenCalled();
  });

  it("needs the requested document it is for", async () => {
    expect(await saveDocument(clients, ID, { ...input, requestId: "Certificado médico" })).toEqual({ status: "invalid" });
    expect(buckets["document-inbox"].download).not.toHaveBeenCalled();
  });

  it("never reads a file outside the folder of the athlete", async () => {
    for (const inboxPath of [`${DOCUMENT}/22222222-2222-4222-8222-222222222222.pdf`, `${ID}/../otro.pdf`, ""]) {
      expect(await saveDocument(clients, ID, { ...input, inboxPath })).toEqual({ status: "invalid" });
    }
    expect(buckets["document-inbox"].download).not.toHaveBeenCalled();
    expect(buckets["document-inbox"].remove).not.toHaveBeenCalled();
  });

  it("logs codes, never the name or the path", async () => {
    buckets.documents.upload.mockResolvedValue({ error: { name: "StorageApiError", message: INBOX_PATH } });
    expect(await saveDocument(clients, ID, input)).toEqual({ status: "error" });
    expect(console.error).toHaveBeenCalledExactlyOnceWith("documents: upload StorageApiError");
  });
});

describe("deleting", () => {
  it("deletes the row and then its file", async () => {
    rpc.mockResolvedValue({ data: `${ID}/a.pdf`, error: null });
    expect(await deleteDocument(clients, DOCUMENT)).toEqual({ status: "deleted" });
    expect(buckets.documents.remove).toHaveBeenCalledExactlyOnceWith([`${ID}/a.pdf`]);
  });

  it("is done although Storage fails: without the row nobody opens the file", async () => {
    rpc.mockResolvedValue({ data: `${ID}/a.pdf`, error: null });
    buckets.documents.remove.mockResolvedValue({ error: { name: "StorageUnknownError" } });
    expect(await deleteDocument(clients, DOCUMENT)).toEqual({ status: "deleted" });
    expect(console.error).toHaveBeenCalledOnce();
  });

  it("needs the typed word for many, also when the action is called without the screen", async () => {
    expect(await deleteDocumentsOf(clients, ID, "eliminar")).toEqual({ status: "error" });
    expect(await deleteEveryDocument(clients, "athlete", 3, "")).toEqual({ status: "error" });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("deletes the files of many in parts", async () => {
    const paths = Array.from({ length: 450 }, (_, index) => `${ID}/${index}.pdf`);
    rpc.mockResolvedValue({ data: paths, error: null });
    expect(await deleteEveryDocument(clients, "coach", 450, "ELIMINAR")).toEqual({ status: "deleted", count: 450 });
    expect(rpc).toHaveBeenCalledExactlyOnceWith("delete_all_documents", { p_audience: "coach", p_expected: 450 });
    expect(buckets.documents.remove.mock.calls.map(([part]) => part.length)).toEqual([200, 200, 50]);
  });

  it("deletes nothing when there are no longer as many as the admin saw", async () => {
    rpc.mockResolvedValue({ data: null, error: null });
    expect(await deleteEveryDocument(clients, "athlete", 3, "ELIMINAR")).toEqual({ status: "changed" });
    expect(buckets.documents.remove).not.toHaveBeenCalled();
  });

  it("the hourly job deletes the leftovers of each bucket", async () => {
    rpc.mockResolvedValue({ data: [{ bucket: "document-inbox", path: "a" }, { bucket: "documents", path: "b" }], error: null });
    expect(await deleteLeftoverFiles(clients.admin)).toEqual({ files: 2 });
    expect(buckets["document-inbox"].remove).toHaveBeenCalledExactlyOnceWith(["a"]);
    expect(buckets.documents.remove).toHaveBeenCalledExactlyOnceWith(["b"]);
  });
});
