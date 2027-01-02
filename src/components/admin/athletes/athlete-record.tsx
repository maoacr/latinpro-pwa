import { cn } from "cn";
import { PhoneIcon } from "lucide-react";
import Link from "@/components/navigation/app-link";

import { NO_PHONE } from "@/components/account/words";
import { shellCyanText } from "@/components/app-shell/shell-styles";
import { EmergencyCard } from "@/components/coach-athletes/emergency-card";
import { callButton, cardHeader, cardTitle } from "@/components/coach-athletes/styles";
import { detailValue } from "@/components/personalized/detail-row";
import { ASK_CHANGE } from "@/components/guardians/words";
import { athleteActionPath, athleteCorrectionPath } from "@/lib/athletes/filters";
import { formatEffectiveDate } from "@/lib/athletes/level-history";
import type { AthleteRecord, RecordGuardian } from "@/lib/athletes/record";
import { phoneText, telHref } from "@/lib/coach-athletes/athletes";
import type { CancelResult } from "@/lib/guardians/change";
import type { ContactSection } from "@/lib/onboarding/schema";
import { ageOn, contradictsMinorMark } from "@/lib/people/age";

import { ActionRow } from "./athlete-profile";
import { PendingGuardianChange } from "./pending-guardian-change";
import { adminFocus, listDivider, note, rowMeta, sectionCard, warningNote } from "./styles";

/*
 * Who to call and where she lives, first in "Datos" of her profile. The emergency contact is the
 * same card her coach sees. The artboard draws one "Acudiente" row with name and phone: the rest of
 * the data of ADR-0022 uses the same row, with the round call button of the coach's list.
 *
 * Each card opens the form that corrects it (owner, L96), and "Acudientes" also the one that asks for
 * another main guardian (L102). Her birth date is only to read: she
 * changes it in "Mi cuenta" (ADR-0035).
 */

export const NO_EMERGENCY = "Todavía no tiene contacto de emergencia. La app se lo pide en su primer ingreso.";
export const RECORD_TITLE = "Contacto y acudientes";
export const GUARDIANS_TITLE = "Acudientes";
export const CONTACT_TITLE = "Contacto";
export const EMPTY_RECORD = "Todavía no ha llenado sus datos. La app se los pide en su primer ingreso.";
export const STATE_NOTE: Partial<Record<AthleteRecord["state"], string>> = {
  preloaded: "Estos datos los registró la academia. La deportista los revisa y completa en su primer ingreso.",
  "in-progress": "Todavía no termina su primer ingreso, así que puede faltar información. Podrás corregirla cuando lo termine.",
};
export const MISSING = "Falta completar";
export const CHANGE_ROW_TEXT = "El nuevo acudiente acepta los términos en la app de la deportista";
export const minorMismatch = (isMinor: boolean) =>
  `No coincide con su registro como ${isMinor ? "menor" : "mayor"} de edad. Si es un error, cambia "Es adulta" más abajo.`;

const CORRECTION: Record<ContactSection, string> = {
  contacto: "contacto",
  acudiente: "acudientes",
  emergencia: "contacto de emergencia",
};

/** Opens the form of one section: "Corregir" what is there, or "Agregar" what is not. */
function Correct({ id, section, isMissing = false }: { id: string; section: ContactSection; isMissing?: boolean }) {
  const label = isMissing ? "Agregar" : "Corregir";
  return (
    <Link
      href={athleteCorrectionPath(id, section)}
      aria-label={`${label} ${CORRECTION[section]}`}
      className={cn("hit-44 -my-2 shrink-0 rounded-sm py-2 type-body font-semibold no-underline", shellCyanText, adminFocus)}
    >
      {label}
    </Link>
  );
}

function RecordCard({ id, title, action, children }: {
  id: string;
  title: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className={sectionCard} aria-labelledby={id}>
      <div className={cn(cardHeader, "mb-3")}>
        <h3 id={id} className={cardTitle}>
          {title}
        </h3>
        {action}
      </div>
      {children}
    </section>
  );
}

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
    <li className={cn("flex min-h-11 items-center justify-between gap-3 py-row first:pt-0 last:pb-0", listDivider)}>
      <div className="flex min-w-0 flex-col gap-0.5">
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
  id,
  name,
  isMinor,
  canChangeGuardian,
  cancelChange,
  today,
}: {
  record: AthleteRecord;
  id: string;
  name: string;
  isMinor: boolean;
  canChangeGuardian: boolean;
  cancelChange: (changeId: string) => Promise<CancelResult>;
  /** "YYYY-MM-DD" in Bogotá. */
  today: string;
}) {
  const { birthDate, contact, emergency, guardians, change, state } = record;
  const main = guardians.find((guardian) => guardian.isMain);
  const second = guardians.find((guardian) => !guardian.isMain);
  const place = [contact.neighborhood, contact.city].filter(Boolean).join(", ");
  const stateNote = STATE_NOTE[state];
  // While she fills in her first login, her data is hers.
  const canCorrect = state !== "in-progress";
  const emergencyCard = (
    <EmergencyCard
      emergency={emergency}
      emptyText={NO_EMERGENCY}
      action={canCorrect ? <Correct id={id} section="emergencia" isMissing={!emergency} /> : null}
    />
  );
  if (state === "empty") {
    return (
      <>
        {emergencyCard}
        <RecordCard
          id="contacto-y-acudientes"
          title={RECORD_TITLE}
          action={<Correct id={id} section="contacto" isMissing />}
        >
          <p className={rowMeta}>{EMPTY_RECORD}</p>
        </RecordCard>
      </>
    );
  }
  return (
    <>
      {stateNote ? (
        <div role="note" className={state === "preloaded" ? note : warningNote}>
          {stateNote}
        </div>
      ) : null}
      {emergencyCard}
      {isMinor || main ? (
        <RecordCard
          id="acudientes"
          title={GUARDIANS_TITLE}
          // Who accepts the terms is the main guardian: without one there is nothing to correct.
          action={canCorrect && isMinor && main ? <Correct id={id} section="acudiente" /> : null}
        >
          <ul className="m-0 list-none p-0">
            <PersonRow label="Acudiente" person={main} />
            {second ? <PersonRow label="Segundo acudiente" person={second} /> : null}
            {canChangeGuardian ? (
              <ActionRow
                title={ASK_CHANGE}
                meta={CHANGE_ROW_TEXT}
                action={{ href: athleteActionPath(id, "acudiente"), label: "Cambiar", hint: "acudiente principal" }}
              />
            ) : null}
          </ul>
          {change && main ? (
            <PendingGuardianChange change={change} mainName={main.name} cancelAction={cancelChange} />
          ) : null}
        </RecordCard>
      ) : null}
      <RecordCard
        id="contacto"
        title={CONTACT_TITLE}
        action={canCorrect ? <Correct id={id} section="contacto" /> : null}
      >
        <ul className="m-0 list-none p-0">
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
      </RecordCard>
    </>
  );
}
