import { cn } from "cn";
import { ChevronRightIcon, FileIcon } from "lucide-react";
import Link from "next/link";

import { shellFocus } from "@/components/app-shell/shell-styles";
import { rowMeta, sectionCard, sectionTitle } from "@/components/payments/styles";
import { type Audience, type ChecklistItem, progressText } from "@/lib/documents/document";
import { OWN_DOCUMENTS_PATH } from "@/lib/documents/paths";

export const TITLE = "Mis documentos";
export const NOTHING_ASKED = "Los que te pide la academia";

/**
 * Way in to "Mis documentos" from "Mi cuenta" of the athlete and the coach (ADR-0033),
 * with how many are pending. An admin has none to deliver. It has no artboard: the card of "mi cuenta" with the icon
 * and the arrow of the "Más" list.
 */
export function DocumentsLink({ audience, items }: { audience: Audience; items: readonly ChecklistItem[] }) {
  return (
    <Link
      href={OWN_DOCUMENTS_PATH[audience]}
      className={cn(sectionCard, "flex-row items-center text-foreground no-underline", shellFocus)}
    >
      <FileIcon aria-hidden="true" className="size-6 shrink-0 text-accent" />
      <span className="min-w-0 flex-1">
        <span className={cn(sectionTitle, "block")}>{TITLE}</span>
        <span className={cn(rowMeta, "block")}>
          {items.some(({ requested }) => requested) ? progressText(items) : NOTHING_ASKED}
        </span>
      </span>
      <ChevronRightIcon aria-hidden="true" className="size-5 shrink-0 text-muted-foreground" />
    </Link>
  );
}
