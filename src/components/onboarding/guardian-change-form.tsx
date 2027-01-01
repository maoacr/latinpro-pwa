"use client";

import { CHANGE_TITLE } from "@/components/guardians/words";
import { type AcceptAnswer, type PendingChange, outcomeText } from "@/lib/guardians/change";
import type { GuardianPrefill } from "@/lib/onboarding/consent";
import { type ConsentField, type ConsentSeen, type ConsentValues, type FieldErrors, OTHER_GUARDIAN } from "@/lib/onboarding/schema";

import { AcceptanceSheet, type TermsDocument } from "./acceptance-sheet";
import { GuardianFieldset, fieldsOf } from "./consent-guardian";
import { note } from "./styles";
import { LOAD_CURRENT, termsCopy } from "./terms-form";

/*
 * The new main guardian that the academy asked for accepts the terms, and only then takes the place
 * (ADR-0021, L102). It has no artboard: it is the sheet of "terminos menor". Leaving it for later lets
 * her in, because the new guardian may not be there.
 */

export const LATER = "Hacerlo después";
export const CHANGE_ERROR = "No pudimos guardar. Inténtalo de nuevo.";
export const CHANGE_CHANGED =
  "Algo cambió mientras tenías esta pantalla abierta, así que todavía no aceptaste. Revisa los datos actuales.";
export const CHANGE_CANCELLED = "La academia canceló este cambio. No aceptaste nada y los acudientes siguen igual.";
export const GO_ON = "Continuar";
export const PHOTOS_NOTE = "Después preguntamos otra vez por el permiso de fotos y videos.";
export const emergencyNote = (name: string) =>
  `El contacto de emergencia sigue siendo ${name}. Se cambia en Mi cuenta.`;
export const NOT_RIGHT = `Nada cambia hasta que acepte. Si este cambio no es correcto, elige "${LATER}" y avísale a la academia.`;

type Failure = Exclude<AcceptAnswer, "accepted"> | "error";

export type GuardianChangeFormProps = {
  change: Pick<PendingChange, "id" | "next" | "stays" | "leaves">;
  prefill: GuardianPrefill;
  /** Who is the emergency contact, when it is somebody who stops being a guardian. */
  emergencyName: string | null;
  documents: TermsDocument[];
  seen: ConsentSeen;
  action: (
    changeId: string,
    values: ConsentValues,
    seen: ConsentSeen,
  ) => Promise<{ status: "invalid"; fieldErrors: FieldErrors<ConsentField> } | { status: Failure }>;
  laterAction: (changeId: string) => Promise<{ status: "error" }>;
};

export function GuardianChangeForm({
  change,
  prefill,
  emergencyName,
  documents,
  seen,
  action,
  laterAction,
}: GuardianChangeFormProps) {
  const { name, relationship } = change.next;
  const { terms, dataPolicy } = termsCopy(true, "first", documents);
  const notes = [outcomeText(change), emergencyName && emergencyNote(emergencyName), PHOTOS_NOTE, NOT_RIGHT];
  return (
    <AcceptanceSheet
      title={CHANGE_TITLE}
      lead={`${name} (${relationship}) será el acudiente principal de la deportista cuando acepte los términos.`}
      isMinor
      terms={terms}
      dataPolicy={dataPolicy}
      documents={documents}
      initial={fieldsOf(OTHER_GUARDIAN, prefill)}
      failures={{
        changed: { message: CHANGE_CHANGED, reload: LOAD_CURRENT },
        cancelled: { message: CHANGE_CANCELLED, reload: GO_ON },
        error: { message: CHANGE_ERROR },
      }}
      action={(values) => action(change.id, values, seen)}
      later={{ label: LATER, action: () => laterAction(change.id) }}
    >
      {({ values, errors, idOf, onChange }) => (
        <>
          <div role="note" className={note}>
            {notes.filter(Boolean).map((text) => (
              <p key={text} className="m-0 not-first:mt-2">
                {text}
              </p>
            ))}
          </div>
          <GuardianFieldset {...{ values, errors, idOf, onChange }} />
        </>
      )}
    </AcceptanceSheet>
  );
}
