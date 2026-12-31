import "server-only";

import { type FileKind, fileKind } from "./kind";
import { optimizePdf } from "./optimize-pdf";

/*
 * What the server does with every uploaded file before keeping it (ADR-0014): it recognizes the
 * file by its content and makes a PDF lighter. Photos already arrive resized and as WebP, or
 * JPEG from Safari (lib/images/encode).
 */

export type LightFile = { kind: FileKind; bytes: Uint8Array<ArrayBuffer> };

/** Null when it is not a PDF, WebP, JPEG or PNG. A PDF that cannot get lighter stays as it came. */
export async function lightenFile(bytes: Uint8Array<ArrayBuffer>): Promise<LightFile | null> {
  const kind = fileKind(bytes);
  if (!kind) return null;
  return { kind, bytes: (kind === "pdf" ? await optimizePdf(bytes) : null) ?? bytes };
}
