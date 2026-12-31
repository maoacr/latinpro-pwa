import "server-only";

import { randomUUID } from "node:crypto";

import { lightenFile } from "@/lib/files/lighten";
import { createAdminClient } from "@/lib/supabase/admin";

import { isOwnReceiptPath } from "./athlete";

/*
 * Makes a PDF receipt lighter before the payment points to it (ADR-0014). A photo already
 * arrives resized from the browser. The lighter copy goes next to the original, with another
 * name, because the database checks the size and type of the file it links: whoever submits it
 * discards the one that is left over. Logs only names of errors.
 */

const PDF = "application/pdf";

/**
 * Path of the lighter copy, or null when the original stays: it is a photo, it cannot get
 * lighter, or something failed. Weight never stops her from paying.
 */
export async function lightenReceipt(userId: string, path: string): Promise<string | null> {
  if (!isOwnReceiptPath(userId, path) || !path.toLowerCase().endsWith(".pdf")) return null;
  try {
    const receipts = createAdminClient().storage.from("receipts");
    const original = await receipts.download(path);
    if (original.error) throw original.error;
    const bytes = new Uint8Array(await original.data.arrayBuffer());
    const light = await lightenFile(bytes);
    if (light?.kind !== "pdf" || light.bytes.length >= bytes.length) return null;

    const copy = path.replace(/[^/]*$/, `${randomUUID()}.pdf`);
    const uploaded = await receipts.upload(copy, light.bytes, { contentType: PDF, upsert: false });
    if (uploaded.error) throw uploaded.error;
    return copy;
  } catch (error) {
    console.error(`lighten receipt: ${error instanceof Error ? error.name : "unknown error"}`);
    return null;
  }
}
