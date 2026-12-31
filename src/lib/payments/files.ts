/*
 * File size limits (ADR-0037 L57), admin-configurable settings: receipt_max_bytes
 * (default 5 MB) and document_max_bytes (default 10 MB). public.submit_payment_receipt
 * rejects receipts above receipt_max_bytes. The receipts bucket file_size_limit
 * (5 MB) is a hard ceiling: raising the setting above it also requires raising the
 * bucket limit.
 */

export const RECEIPT_MAX_BYTES_DEFAULT = 5 * 1024 * 1024;
export const DOCUMENT_MAX_BYTES_DEFAULT = 10 * 1024 * 1024;
export const RECEIPTS_BUCKET_MAX_BYTES = 5 * 1024 * 1024;
export const DOCUMENTS_BUCKET_MAX_BYTES = 10 * 1024 * 1024;

function toMb(bytes: number): string {
  return (bytes / (1024 * 1024)).toLocaleString("es-CO", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
}

/** Spanish error when the file is over the limit; null when it fits. */
export function fileSizeError(sizeBytes: number, maxBytes: number): string | null {
  if (sizeBytes <= maxBytes) return null;
  return `El archivo pesa ${toMb(sizeBytes)} MB; el máximo es ${toMb(maxBytes)} MB.`;
}

/** Effective receipt upload limit: the setting, capped by the bucket ceiling. */
export function receiptUploadLimit(settingBytes: number): number {
  return Math.min(settingBytes, RECEIPTS_BUCKET_MAX_BYTES);
}

/** The same for a document: its buckets take up to 10 MB. */
export function documentUploadLimit(settingBytes: number): number {
  return Math.min(settingBytes, DOCUMENTS_BUCKET_MAX_BYTES);
}
