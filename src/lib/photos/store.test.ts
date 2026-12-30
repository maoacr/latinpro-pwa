import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import type { AccountClients } from "@/lib/accounts/provision-account";

import { JPEG_WITH_GPS, PNG } from "./fixtures";
import { PHOTO_MAX_BYTES } from "./photo";
import { PHOTO_URL_SECONDS, removeProfilePhoto, saveProfilePhoto, signPhotoUrl, signPhotoUrls } from "./store";

const ID = "11111111-1111-4111-8111-111111111111";
const OLD = "22222222-2222-4222-8222-222222222222.webp";
const PATH = new RegExp(`^${ID}/[0-9a-f-]{36}\\.jpg$`);

const photo = (base64 = JPEG_WITH_GPS) => new Blob([Buffer.from(base64, "base64")]);

const bucket = { upload: vi.fn(), list: vi.fn(), remove: vi.fn(), createSignedUrls: vi.fn() };
const rpc = vi.fn();
const client = { rpc, storage: { from: () => bucket } };
const clients = { session: client, admin: client } as unknown as AccountClients;

beforeEach(() => {
  bucket.upload.mockReset().mockResolvedValue({ error: null });
  bucket.list.mockReset().mockImplementation(async () => {
    const uploaded = bucket.upload.mock.calls.map(([path]) => ({ name: path.split("/")[1] }));
    return { data: [{ name: OLD }, ...uploaded], error: null };
  });
  bucket.remove.mockReset().mockResolvedValue({ error: null });
  bucket.createSignedUrls.mockReset();
  rpc.mockReset().mockResolvedValue({ error: null });
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

describe("saveProfilePhoto", () => {
  it("uploads the clean photo with a random name, links it and deletes the old file", async () => {
    expect(await saveProfilePhoto(clients, ID, photo())).toEqual({ status: "saved" });
    const [path, bytes, options] = bucket.upload.mock.calls[0];
    expect(path).toMatch(PATH);
    expect(Buffer.from(bytes).toString("latin1")).not.toContain("Secret");
    expect(options).toEqual({ contentType: "image/jpeg", cacheControl: "300", upsert: false });
    expect(rpc).toHaveBeenCalledExactlyOnceWith("set_profile_photo", { p_profile_id: ID, p_path: path });
    expect(bucket.remove).toHaveBeenCalledExactlyOnceWith([`${ID}/${OLD}`]);
  });

  it.each([
    ["no file", null],
    ["a text field", "photo"],
    ["another format", photo(PNG)],
    ["a file over the limit", new Blob([new Uint8Array(PHOTO_MAX_BYTES + 1)])],
  ])("refuses %s without uploading anything", async (_name, file) => {
    expect(await saveProfilePhoto(clients, ID, file)).toEqual({ status: "invalid" });
    expect(bucket.upload).not.toHaveBeenCalled();
  });

  it("deletes only the uploaded file when the database refuses the change", async () => {
    rpc.mockResolvedValue({ error: { code: "42501" } });
    expect(await saveProfilePhoto(clients, ID, photo())).toEqual({ status: "forbidden" });
    expect(bucket.remove).toHaveBeenCalledExactlyOnceWith([bucket.upload.mock.calls[0][0]]);
    expect(bucket.list).not.toHaveBeenCalled();
  });

  it("answers error when the upload fails, without linking or logging the path", async () => {
    bucket.upload.mockResolvedValue({ error: { name: "StorageApiError" } });
    expect(await saveProfilePhoto(clients, ID, photo())).toEqual({ status: "error" });
    expect(rpc).not.toHaveBeenCalled();
    expect(console.error).toHaveBeenCalledExactlyOnceWith("profile photo: upload StorageApiError");
  });

  it("keeps the new photo when the old file could not be deleted", async () => {
    bucket.remove.mockResolvedValue({ error: { name: "StorageApiError" } });
    expect(await saveProfilePhoto(clients, ID, photo())).toEqual({ status: "saved" });
  });
});

describe("removeProfilePhoto", () => {
  it("unlinks the photo and deletes every file of the owner", async () => {
    expect(await removeProfilePhoto(clients, ID)).toEqual({ status: "saved" });
    expect(rpc).toHaveBeenCalledExactlyOnceWith("set_profile_photo", { p_profile_id: ID, p_path: undefined });
    expect(bucket.remove).toHaveBeenCalledExactlyOnceWith([`${ID}/${OLD}`]);
  });

  it("deletes nothing when the database refuses", async () => {
    rpc.mockResolvedValue({ error: { code: "42501" } });
    expect(await removeProfilePhoto(clients, ID)).toEqual({ status: "forbidden" });
    expect(bucket.remove).not.toHaveBeenCalled();
  });

  it("does not say it is done while the file is still there", async () => {
    bucket.remove.mockResolvedValue({ error: { name: "StorageApiError" } });
    expect(await removeProfilePhoto(clients, ID)).toEqual({ status: "error" });
  });
});

describe("signPhotoUrls", () => {
  it("signs the existing photos in one call, for a short time", async () => {
    bucket.createSignedUrls.mockResolvedValue({
      data: [
        { path: "a/1.webp", signedUrl: "https://x/a", error: null },
        { path: "b/2.webp", signedUrl: "", error: "not found" },
      ],
      error: null,
    });
    const urls = await signPhotoUrls(clients.session, ["a/1.webp", null, "b/2.webp", undefined]);
    expect(bucket.createSignedUrls).toHaveBeenCalledExactlyOnceWith(["a/1.webp", "b/2.webp"], PHOTO_URL_SECONDS);
    expect([...urls]).toEqual([["a/1.webp", "https://x/a"]]);
  });

  it("asks for nothing when nobody has a photo", async () => {
    expect((await signPhotoUrls(clients.session, [null])).size).toBe(0);
    expect(await signPhotoUrl(clients.session, null)).toBeNull();
    expect(bucket.createSignedUrls).not.toHaveBeenCalled();
  });

  it("falls back to no photo when signing fails", async () => {
    bucket.createSignedUrls.mockResolvedValue({ data: null, error: { name: "StorageApiError" } });
    expect(await signPhotoUrl(clients.session, "a/1.webp")).toBeNull();
  });
});
