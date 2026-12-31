import { cn } from "cn";
import { PhoneIcon } from "lucide-react";

import { NO_PHONE } from "@/components/account/words";
import { EmergencyCard } from "@/components/coach-athletes/emergency-card";
import { callButton, cardTitle } from "@/components/coach-athletes/styles";
import { detailValue } from "@/components/personalized/detail-row";
import { formatEffectiveDate } from "@/lib/athletes/level-history";
import type { AthleteRecord, RecordGuardian } from "@/lib/athletes/record";
import { phoneText, telHref } from "@/lib/coach-athletes/athletes";
import { ageOn, contradictsMinorMark } from "@/lib/people/age";

import { listDivider, note, rowMeta, sectionCard, warningNote } from "./styles";

/*
 * Who to call and where she lives, first in "Datos" of her profile. The emergency contact is the
 * same card her coach sees. The artboard draws one "Acudiente" row with name and phone: the rest of
 * the data of ADR-0022 uses the same row, with the round call button of the coach's list.
 *
 * Only to read: after her first login she changes it in "Mi cuenta" (ADR-0035).
 */

export const NO_EMERGENCY = "Todavía no tiene contacto de emergencia. La app se lo pide en su primer ingreso.";
export const RECORD_TITLE = "Contacto y acudientes";
export const EMPTY_RECORD = "Todavía no ha llenado sus datos. La app se los pide en su primer ingreso.";
export const STATE_NOTE: Partial<Record<AthleteRecord["state"], string>> = {
  preloaded: "Estos datos los registró la academia. La deportista los revisa y completa en su primer ingreso.",
  "in-progress": "Todavía no termina su primer ingreso, así que puede faltar información.",
};
export const MISSING = "Falta completar";
export const minorMismatch = (isMinor: boolean) =>
  `No coincide con su registro como ${isMinor ? "menor" : "mayor"} de edad. Si es un error, cambia "Es adulta" más abajo.`;

function Row({
  label,
  value,
  meta,
  warning,
  call,
}: {
  label: string;
  /** Null when it is missing. */
  value: string | null;
  meta?: string | null;
  warning?: string | null;
  /** Phone to call, with who answers. */
  call?: { phone: string; name: string } | null;
}) {
  return (
    <li className={cn("flex min-h-11 items-center justify-between gap-4 py-4 first:pt-0 last:pb-0", listDivider)}>
      <div className="flex min-w-0 flex-col gap-1">
        <p className={rowMeta}>{label}</p>
        <p className={value ? detailValue : rowMeta}>{value ?? MISSING}</p>
        {meta ? <p className={cn(rowMeta, "break-words")}>{meta}</p> : null}
        {warning ? <p className={cn(rowMeta, "text-award")}>{warning}</p> : null}
      </div>
      {call ? (
        <a href={telHref(call.phone)} aria-label={`Llamar a ${call.name}`} className={callButton}>
          <PhoneIcon aria-hidden="true" className="size-4.5" />
        </a>
      ) : null}
    </li>
  );
}

function PersonRow({
  label,
  person,
}: {
  label: string;
  person: RecordGuardian | undefined;
}) {
  if (!person) return <Row label={label} value={null} />;
  const { name, relationship, phone } = person;
  return (
    <Row
      label={label}
      value={name}
      meta={`${relationship} · ${phoneText(phone)}`}
      call={{ phone, name }}
    />
  );
}

export function AthleteRecordCards({
  record,
  name,
  isMinor,
  today,
}: {
  record: AthleteRecord;
  name: string;
  isMinor: boolean;
  /** "YYYY-MM-DD" in Bogotá. */
  today: string;
}) {
  const { birthDate, contact, emergency, guardians, state } = record;
  const main = guardians.find((guardian) => guardian.isMain);
  const second = guardians.find((guardian) => !guardian.isMain);
  const place = [contact.neighborhood, contact.city].filter(Boolean).join(", ");
  const stateNote = STATE_NOTE[state];
  const title = (
    <h3 id="contacto-y-acudientes" className={cn(cardTitle, "mb-6")}>
      {RECORD_TITLE}
    </h3>
  );
  if (state === "empty") {
    return (
      <section className={sectionCard} aria-labelledby="contacto-y-acudientes">
        {title}
        <p className={rowMeta}>{EMPTY_RECORD}</p>
      </section>
    );
  }
  return (
    <>
      {stateNote ? (
        <div role="note" className={state === "preloaded" ? note : warningNote}>
          {stateNote}
        </div>
      ) : null}
      <EmergencyCard emergency={emergency} emptyText={NO_EMERGENCY} />
      <section className={sectionCard} aria-labelledby="contacto-y-acudientes">
        {title}
        <ul className="m-0 list-none p-0">
          {isMinor || main ? <PersonRow label="Acudiente" person={main} /> : null}
          {second ? <PersonRow label="Segundo acudiente" person={second} /> : null}
          <Row
            label="Celular de la deportista"
            value={contact.phone ? phoneText(contact.phone) : NO_PHONE}
            call={contact.phone ? { phone: contact.phone, name } : null}
          />
          <Row label="Dirección" value={contact.address ?? (place || null)} meta={contact.address ? place : null} />
          <Row
            label="Fecha de nacimiento"
            value={birthDate && `${formatEffectiveDate(birthDate)} · ${ageOn(birthDate, today)} años`}
            warning={birthDate && contradictsMinorMark(birthDate, isMinor, today) ? minorMismatch(isMinor) : null}
          />
        </ul>
      </section>
    </>
  );
}
