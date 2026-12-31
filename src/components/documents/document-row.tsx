import { EyeIcon } from "lucide-react";

import { type DeliveredDocument, documentMeta } from "@/lib/documents/document";
import { documentFilePath } from "@/lib/documents/paths";

import { documentActions, documentRow, documentText, openAction, rowMeta, rowName } from "./styles";

export const BY_ACADEMY = "Subido por la academia";

/** What the file is, and who uploaded it when it was not its owner. */
export function DocumentMeta({ document }: { document: DeliveredDocument }) {
  return (
    <>
      <p className={rowMeta}>{documentMeta(document)}</p>
      {document.byAcademy ? <p className={rowMeta}>{BY_ACADEMY}</p> : null}
    </>
  );
}

/** "Ver": opens the file in another tab. */
export function OpenDocument({ document, label = document.name }: { document: DeliveredDocument; label?: string }) {
  return (
    <a
      href={documentFilePath(document.id)}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`Ver ${label}`}
      className={openAction}
    >
      <EyeIcon aria-hidden="true" className="size-4.5" />
    </a>
  );
}

/** A delivered document that is only read. */
export function DocumentRow({
  document,
  title = <p className={`${rowName} break-words`}>{document.name}</p>,
  label,
}: {
  document: DeliveredDocument;
  /** Instead of the name of the document alone. */
  title?: React.ReactNode;
  /** Names the document for "Ver", which is only an icon. */
  label?: string;
}) {
  return (
    <li className={documentRow}>
      <div className={documentText}>
        {title}
        <DocumentMeta document={document} />
      </div>
      <div className={documentActions}>
        <OpenDocument document={document} label={label} />
      </div>
    </li>
  );
}
