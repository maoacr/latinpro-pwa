"use client";

import { cn } from "cn";

import type { ConsentResult, ConsentSeen, ConsentValues } from "@/lib/onboarding/schema";

import { AcceptanceSheet, type TermsDocument } from "./acceptance-sheet";
import {
  ConsentGuardian,
  type GuardianContext,
  asksWhoStays,
  firstGuardianFields,
  guardianFields,
} from "./consent-guardian";
import { note } from "./styles";

/*
 * "Primer ingreso · … · terminos menor | terminos adulto | terminos nueva version |
 * terminos texto completo" with the ADR-0021 overrides (S9):
 *
 * - two separate checkboxes (terms, data policy) in every variant, new version included;
 * - minors: the guardian's name by parts (L71), document type and number, relationship and the
 *   legal-representative declaration are collected WITH the acceptance. Who the academy
 *   registered is chosen and not written again (L101, consent-guardian);
 * - the consent states that health data is sensitive and optional (ADR-0022).
 */

export type TermsFormProps = {
  isMinor: boolean;
  variant: "first" | "new-version";
  documents: TermsDocument[];
  /** The guardians that are already known, for a minor. */
  guardian: GuardianContext;
  /** What this sheet shows: it is accepted only if it is still so. */
  seen: ConsentSeen;
  action: (values: ConsentValues, seen: ConsentSeen) => Promise<ConsentResult>;
};

export const CONSENT_SERVER_ERROR = "No pudimos registrar la aceptación. Inténtalo de nuevo.";
export const CONSENT_CHANGED =
  "La academia cambió algo mientras tenías esta pantalla abierta, así que todavía no aceptaste. Revisa los datos actuales.";
export const LOAD_CURRENT = "Ver los datos actuales";

function versionOf(documents: TermsDocument[], kind: TermsDocument["kind"]) {
  return documents.find((document) => document.kind === kind)?.version ?? 1;
}

export function termsCopy(isMinor: boolean, variant: TermsFormProps["variant"], documents: TermsDocument[]) {
  const terms = versionOf(documents, "terms");
  const policy = versionOf(documents, "data_policy");
  if (variant === "new-version") {
    return {
      title: "Hay cambios en los términos",
      lead: "Revísalos antes de seguir usando la app.",
      terms: isMinor
        ? `Acepto la versión ${terms} de los términos como acudiente responsable`
        : `Acepto la versión ${terms} de los términos y condiciones`,
      dataPolicy: isMinor
        ? `Autorizo el tratamiento de los datos de la deportista (versión ${policy} de la política)`
        : `Acepto la versión ${policy} de la política de tratamiento de datos`,
    };
  }
  return isMinor
    ? {
        title: "Términos y condiciones",
        lead: "Como la deportista es menor de edad, los términos los acepta su acudiente.",
        terms: "Acepto los términos como acudiente responsable",
        dataPolicy: "Autorizo el tratamiento de los datos de la deportista",
      }
    : {
        title: "Términos y condiciones",
        lead: "Revisa y acepta los términos y la política de datos para continuar.",
        terms: "Acepto los términos y condiciones",
        dataPolicy: "Acepto la política de tratamiento de datos",
      };
}

export function TermsForm({ isMinor, variant, documents, guardian, seen, action }: TermsFormProps) {
  return (
    <AcceptanceSheet
      {...termsCopy(isMinor, variant, documents)}
      isMinor={isMinor}
      documents={documents}
      initial={firstGuardianFields(guardian)}
      asksWhoStays={(guardianId) => asksWhoStays(guardian, guardianId)}
      failures={{
        changed: { message: CONSENT_CHANGED, reload: LOAD_CURRENT },
        error: { message: CONSENT_SERVER_ERROR },
      }}
      action={(values) => action(values, seen)}
    >
      {({ onRestart, ...form }) => (
        <>
          {variant === "new-version" ? (
            <ul className={cn(note, "list-none")}>
              {documents.map((document) => (
                <li key={document.kind}>
                  {document.title} · Versión {document.version}
                </li>
              ))}
            </ul>
          ) : null}
          {isMinor ? (
            <ConsentGuardian
              context={guardian}
              {...form}
              onChoose={(guardianId) => onRestart(guardianFields(guardian, guardianId))}
            />
          ) : null}
        </>
      )}
    </AcceptanceSheet>
  );
}
