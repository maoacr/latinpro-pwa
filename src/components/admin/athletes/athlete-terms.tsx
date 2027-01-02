import { cn } from "cn";

import { badgeTones } from "@/components/payments/styles";
import { type AcceptanceRow, acceptanceText } from "@/lib/athletes/acceptances";

import { listDivider, note, rowMeta, rowName, sectionCard } from "./styles";

/*
 * "Admin · movil|tablet|escritorio · deportista ficha terminos" (ADR-0021): one row for each
 * version, with who accepted it and when. A published version without acceptance has the same row
 * with "Pendiente", which the artboard does not draw. Nobody accepts from here.
 */

export const TERMS_NOTE =
  "Estas aceptaciones quedan registradas con versión, fecha y quién aceptó. No se pueden editar.";
export const PENDING_TEXT = "Se aceptan dentro de la app, con el usuario de la deportista.";
export const NO_DOCUMENTS = "Todavía no hay términos publicados.";

export function AthleteTerms({ rows }: { rows: readonly AcceptanceRow[] }) {
  return (
    <>
      <section className={sectionCard} aria-label="Términos aceptados">
        {rows.length ? (
          <ul className="m-0 list-none p-0">
            {rows.map(({ kind, version, title, accepted }) => (
              <li
                key={`${kind}-${version}-${accepted?.acceptedAt}`}
                className={cn("flex items-center justify-between gap-3 py-row first:pt-0 last:pb-0", listDivider)}
              >
                <div className="flex min-w-0 flex-col gap-0.5">
                  <p className={rowName}>{`${title} · versión ${version}`}</p>
                  <p className={cn(rowMeta, "break-words")}>
                    {accepted ? acceptanceText(kind, accepted) : PENDING_TEXT}
                  </p>
                </div>
                <span className={cn(accepted ? badgeTones.info : badgeTones.award, "shrink-0")}>
                  {accepted ? "Aceptada" : "Pendiente"}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className={rowMeta}>{NO_DOCUMENTS}</p>
        )}
      </section>
      <div role="note" className={note}>
        {TERMS_NOTE}
      </div>
    </>
  );
}
