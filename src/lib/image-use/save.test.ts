// @vitest-environment node
import sharp from "sharp";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import type { AccountClients } from "@/lib/accounts/provision-account";

import { IMAGE_MESSAGES } from "./answer";
import { saveImageAnswer } from "./save";

const ID = "11111111-1111-4111-8111-111111111111";
const DOCUMENT = "00000000-0000-4000-8000-000000000001";

const insert = vi.fn();
const from = vi.fn(() => ({ insert }));
const rpc = vi.fn();
const bucket = { upload: vi.fn(), remove: vi.fn() };
const bucketOf = vi.fn<(name: string) => typeof bucket>(() => bucket);
const clients = { session: { rpc, from }, admin: { storage: { from: bucketOf } } } as unknown as AccountClients;

let image: string;

const save = (values: object) =>
  saveImageAnswer(clients, {
    userId: ID,
    ip: "203.0.113.9",
    userAgent: "x".repeat(600),
    values: { documentId: DOCUMENT, answer: "yes", declarationAccepted: true, opinionHeard: true, signature: null, ...values },
  });

beforeEach(async () => {
  insert.mockReset().mockResolvedValue({ error: null });
  rpc.mockReset().mockResolvedValue({ data: [{ authorized: null, answered_by: "guardian" }], error: null });
  bucket.upload.mockReset().mockResolvedValue({ error: null });
  bucket.remove.mockReset().mockResolvedValue({ error: null });
  vi.spyOn(console, "error").mockImplementation(() => {});
  const drawing = '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="360"><path d="M50 200 L 550 90" stroke="#000" stroke-width="6"/></svg>';
  image = `data:image/png;base64,${(await sharp(Buffer.from(drawing)).png().toBuffer()).toString("base64")}`;
});
afterEach(() => vi.restoreAllMocks());

it("keeps the signature in its own bucket and saves the answer with the session of the athlete", async () => {
  expect(await save({ signature: { method: "drawn", image } })).toEqual({ status: "saved" });
  expect(bucketOf).toHaveBeenCalledWith("image-signatures");
  const [path, bytes, options] = bucket.upload.mock.calls[0];
  expect(path).toMatch(new RegExp(`^${ID}/[0-9a-f-]{36}-[0-9a-f]{64}\\.webp$`));
  expect(options).toMatchObject({ contentType: "image/webp", upsert: false });
  expect(bytes.length).toBeLessThan(50_000);
  expect(insert).toHaveBeenCalledExactlyOnceWith({
    profile_id: ID,
    legal_document_id: DOCUMENT,
    authorized: true,
    declaration_accepted: true,
    opinion_heard: true,
    ip: "203.0.113.9",
    user_agent: "x".repeat(512),
    signature_path: path,
    signature_method: "drawn",
  });
});

it("a no saves no signature, even when one arrives", async () => {
  expect(await save({ answer: "no", signature: { method: "drawn", image } })).toEqual({ status: "saved" });
  expect(bucket.upload).not.toHaveBeenCalled();
  expect(insert.mock.calls[0][0]).not.toHaveProperty("signature_path");
});

it("a yes without a signature, or with an empty paper, saves nothing", async () => {
  expect(await save({})).toEqual({ status: "invalid", fieldErrors: { signature: IMAGE_MESSAGES.signatureRequired } });
  const paper = await sharp({ create: { width: 600, height: 360, channels: 3, background: "white" } }).png().toBuffer();
  const empty = { method: "uploaded", image: `data:image/png;base64,${paper.toString("base64")}` };
  expect(await save({ signature: empty })).toEqual({
    status: "invalid",
    fieldErrors: { signature: IMAGE_MESSAGES.signatureUnreadable },
  });
  expect(bucket.upload).not.toHaveBeenCalled();
  expect(insert).not.toHaveBeenCalled();
});

it("deletes the file when the database refuses the answer, and logs no path", async () => {
  insert.mockResolvedValue({ error: { code: "55000" } });
  bucket.remove.mockResolvedValue({ error: { name: "StorageApiError" } });
  await expect(save({ signature: { method: "drawn", image } })).rejects.toThrow(/^image_authorizations: 55000$/);
  expect(bucket.remove).toHaveBeenCalledExactlyOnceWith([bucket.upload.mock.calls[0][0]]);
  expect(console.error).toHaveBeenCalledExactlyOnceWith("signature: discard StorageApiError");
});
