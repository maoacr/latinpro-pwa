import { cn } from "cn";
import Link from "@/components/navigation/app-link";

import { pageSubtitle, pageTitle, secondaryButton, sectionCard } from "@/components/admin/athletes/styles";
import type { ChecklistItem, SaveDocumentAction } from "@/lib/documents/document";

import { UploadForm } from "./upload-form";

export const NOT_ASKED = {
  title: "Ya no se pide",
  text: "La academia dejó de pedir este documento. En la lista están los pendientes.",
  back: "Volver a la lista",
};

/**
 * The form of one requested document. When the academy stops asking for it, also with the form
 * open, it says so in its place: sending her to the list without a word would look like a failure.
 */
export function UploadScreen({
  requestId,
  items,
  backHref,
  ...form
}: {
  ownerId: string;
  requestId: string;
  items: readonly ChecklistItem[];
  maxBytes: number;
  action: SaveDocumentAction;
  backHref: string;
}) {
  const item = items.find((each) => each.requestId === requestId && each.requested);
  if (item) {
    return (
      <UploadForm {...form} request={{ id: item.requestId, name: item.name }} current={item.document} backHref={backHref} />
    );
  }
  return (
    <section role="status" className={cn(sectionCard, "flex flex-col items-center gap-4 text-center")}>
      <div>
        <h2 className={cn(pageTitle, "md:text-[1.75rem]")}>{NOT_ASKED.title}</h2>
        <p className={pageSubtitle}>{NOT_ASKED.text}</p>
      </div>
      <Link href={backHref} className={cn(secondaryButton, "w-full md:w-auto")}>
        {NOT_ASKED.back}
      </Link>
    </section>
  );
}
