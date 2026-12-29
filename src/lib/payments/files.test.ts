import { describe, expect, it } from "vitest";

import {
  DOCUMENT_MAX_BYTES_DEFAULT,
  RECEIPT_MAX_BYTES_DEFAULT,
  RECEIPTS_BUCKET_MAX_BYTES,
  fileSizeError,
  receiptUploadLimit,
} from "./files";

describe("file size limits (settings receipt_max_bytes / document_max_bytes)", () => {
  it("defaults to 5 MB receipts and 10 MB documents", () => {
    expect(RECEIPT_MAX_BYTES_DEFAULT).toBe(5_242_880);
    expect(DOCUMENT_MAX_BYTES_DEFAULT).toBe(10_485_760);
  });

  it("accepts a file up to the limit and rejects one byte more", () => {
    expect(fileSizeError(5_242_880, 5_242_880)).toBeNull();
    expect(fileSizeError(5_242_881, 5_242_880)).toBe("El archivo pesa 5,0 MB; el máximo es 5,0 MB.");
  });

  it("never lets a receipt exceed the bucket ceiling, even if the setting is higher", () => {
    expect(RECEIPTS_BUCKET_MAX_BYTES).toBe(5_242_880);
    expect(receiptUploadLimit(10_485_760)).toBe(5_242_880);
    expect(receiptUploadLimit(1_000_000)).toBe(1_000_000);
  });
});
