import { cn } from "cn";
import { ChevronRightIcon } from "lucide-react";
import Link from "@/components/navigation/app-link";
import { useId } from "react";

import { shellFocus } from "@/components/app-shell/shell-styles";
import { fieldHint, optionalTag } from "@/components/forms/styles";
import { CLUB_TAG } from "@/components/forms/words";
import { listCard } from "@/components/payments/styles";

/*
 * Rows of the "mi cuenta" artboards: what the academy keeps ("Cargado por el club"), and what she
 * edits, with an arrow that opens its form.
 */

const row = "border-b border-primary-foreground/8 py-4 last:border-b-0";
const strong = "m-0 text-[0.9375rem] leading-[1.35] font-semibold break-words";

export function RowsCard({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <section aria-label={label} className={listCard}>
      <ul className="m-0 flex list-none flex-col p-0">{children}</ul>
    </section>
  );
}

export function ClubRow({ label, value }: { label: string; value: string }) {
  return (
    <li className={cn(row, "flex flex-col gap-2")}>
      <div className="flex items-end justify-between gap-2">
        <p className={fieldHint}>{label}</p>
        <span className={optionalTag}>{CLUB_TAG}</span>
      </div>
      <p className={strong}>{value}</p>
    </li>
  );
}

export function EditRow({
  title,
  lines,
  note,
  href,
  verb = "Editar",
}: {
  title: string;
  /** What is saved, or that nothing is. */
  lines: readonly string[];
  note?: string | null;
  href: string;
  /** What the row does, for who does not see the arrow. */
  verb?: string;
}) {
  const id = useId();
  return (
    <li className={row}>
      <Link
        href={href}
        aria-label={`${verb} ${title}`}
        aria-describedby={id}
        className={cn("flex items-center justify-between gap-4 rounded-lg text-foreground no-underline", shellFocus)}
      >
        <span className="flex min-w-0 flex-col gap-1">
          <span className={strong}>{title}</span>
          <span id={id} className="flex flex-col gap-1">
            {lines.map((line) => (
              <span key={line} className={cn(fieldHint, "break-words")}>
                {line}
              </span>
            ))}
            {note ? <span className={cn(fieldHint, "text-award")}>{note}</span> : null}
          </span>
        </span>
        <ChevronRightIcon aria-hidden="true" className="size-4.5 shrink-0 text-muted-foreground" />
      </Link>
    </li>
  );
}
