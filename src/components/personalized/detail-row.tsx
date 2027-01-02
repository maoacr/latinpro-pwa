import { cn } from "cn";

import { listDivider, rowMeta, rowName } from "@/components/admin/athletes/styles";

/** A fact of a class: "Día y hora" over its value ("Deportista · … · clase detalle"). */
export function DetailRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <li className={cn("flex flex-col gap-1 py-row first:pt-0 last:pb-0", listDivider)}>
      <p className={rowMeta}>{label}</p>
      {children}
    </li>
  );
}

export const detailValue = cn(rowName, "break-words");
