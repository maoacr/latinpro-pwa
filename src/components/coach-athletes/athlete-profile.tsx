import { cn } from "cn";

import { rowMeta, rowName, sectionCard } from "@/components/admin/athletes/styles";
import { SegmentedLinks } from "@/components/admin/segmented-links";
import { DocumentRow } from "@/components/documents/document-row";
import { DetailRow, detailValue } from "@/components/personalized/detail-row";
import { Avatar } from "@/components/photos/avatar";
import { ProgressBar } from "@/components/progress-bar";
import { percent, summarize, type AthleteMonth } from "@/lib/attendance/classes";
import {
  type CoachAthleteProfile,
  type ContactData,
  phoneText,
  telHref,
} from "@/lib/coach-athletes/athletes";
import { COACH_ATHLETE_TABS, type CoachAthleteTab, coachAthletePath } from "@/lib/coach-athletes/paths";
import type { DeliveredDocument } from "@/lib/documents/document";
import { scheduleLabel } from "@/lib/groups/week";
import { scopeLabel } from "@/lib/training/scope";

import { EmergencyCard } from "./emergency-card";
import { HealthCard } from "./health-card";
import { cardTitle } from "./styles";

/*
 * "Entrenador · movil|tablet|escritorio · deportista perfil" (brief 5.3, ADR-0036): header,
 * tabs, group, attendance of the month and "Información de salud" with its "Sensible" chip.
 *
 * What changes from the artboard:
 * - The emergency contact, the last row there, comes first and with a button that calls:
 *   this screen is opened in an accident. Health goes next.
 * - The insurer and the blood type (ADR-0022) and her contact data (ADR-0036) are added with
 *   the same rows.
 * - No "Pagos": a coach never sees them. No photo, until the owner decides (L66).
 * - "Documentos" is a card of its own under the group, because she can open each one (L87).
 * - "Información restringida" is not used: a coach without permission is not her coach, and
 *   gets the 404 (L69).
 */

export const NO_EMERGENCY_TEXT =
  "Todavía no tiene contacto de emergencia: aparece cuando la deportista llena sus datos. Mientras tanto, pídelo a la administración.";
export const NO_MARKS = "Sin clases marcadas";
export const MONTH_UNAVAILABLE = "No pudimos cargarla";
export const MONTH_LABEL = "Asistencia de este mes";

function ProfileHeader({ athlete }: { athlete: CoachAthleteProfile }) {
  return (
    <section className={cn(sectionCard, "flex items-center gap-4")} aria-label="Deportista">
      <Avatar initials={athlete.initials} photoUrl={null} size="lg" />
      <div className="flex min-w-0 flex-col gap-1">
        <h2 className="m-0 text-lg leading-[normal] font-bold">{athlete.name}</h2>
        {athlete.training.map(scopeLabel).map((label) => (
          <p key={label} className={rowMeta}>
            {label}
          </p>
        ))}
      </div>
    </section>
  );
}

/** The bar of the artboard. Same count as "Asistencias del mes": only the marked classes. */
export function MonthAttendance({ month }: { month: AthleteMonth | null }) {
  const { present, marked } = summarize(month?.classes ?? []);
  const share = percent(present, marked);
  return (
    <div className="flex flex-col gap-2">
      <p className={cn(rowMeta, "flex justify-between gap-4")}>
        <span>{MONTH_LABEL}</span>
        <span>{month === null ? MONTH_UNAVAILABLE : share === null ? NO_MARKS : `${share} %`}</span>
      </p>
      {share === null ? null : <ProgressBar value={share} label={MONTH_LABEL} />}
    </div>
  );
}

function GroupCard({ groups, attendance }: { groups: CoachAthleteProfile["groups"]; attendance: React.ReactNode }) {
  return (
    <section className={sectionCard} aria-label="Grupo y asistencia">
      <ul className="m-0 list-none p-0">
        {groups.map((group) => (
          <li key={group.id} className={cn("flex flex-col gap-1 border-b border-primary-foreground/8 py-4 first:pt-0")}>
            <p className={rowName}>Grupo</p>
            <p className={rowMeta}>{[group.name, scheduleLabel(group.slots)].filter(Boolean).join(" · ")}</p>
          </li>
        ))}
      </ul>
      <div className="pt-4">{attendance}</div>
    </section>
  );
}

export const DOCUMENTS_UNAVAILABLE = "No pudimos cargar los documentos.";
export const NO_DOCUMENTS = "Sin documentos.";

/** She sees them and opens them; only the athlete and the admin change them (ADR-0033). */
export function DocumentsCard({ documents }: { documents: readonly DeliveredDocument[] | null }) {
  return (
    <section className={sectionCard} aria-labelledby="documentos-de-la-deportista">
      <h3 id="documentos-de-la-deportista" className={cn(cardTitle, "mb-6")}>
        Documentos
      </h3>
      {documents?.length ? (
        <ul className="m-0 list-none p-0">
          {documents.map((document) => (
            <DocumentRow key={document.id} document={document} />
          ))}
        </ul>
      ) : (
        <p className={rowMeta}>{documents ? NO_DOCUMENTS : DOCUMENTS_UNAVAILABLE}</p>
      )}
    </section>
  );
}

function ContactCard({ contact }: { contact: ContactData }) {
  const place = [contact.neighborhood, contact.city].filter(Boolean).join(", ");
  if (!contact.phone && !contact.address && !place) return null;
  return (
    <section className={sectionCard} aria-labelledby="contacto-de-la-deportista">
      <h3 id="contacto-de-la-deportista" className={cn(cardTitle, "mb-6")}>
        Contacto
      </h3>
      <ul className="m-0 list-none p-0">
        {contact.phone ? (
          <DetailRow label="Celular de la deportista">
            <a href={telHref(contact.phone)} className={cn(detailValue, "w-fit text-foreground")}>
              {phoneText(contact.phone)}
            </a>
          </DetailRow>
        ) : null}
        {contact.address || place ? (
          <DetailRow label="Dirección">
            <p className={detailValue}>{contact.address ?? place}</p>
            {contact.address && place ? <p className={rowMeta}>{place}</p> : null}
          </DetailRow>
        ) : null}
      </ul>
    </section>
  );
}

export function CoachAthleteSummary({
  athlete,
  today,
  attendance,
  documents,
}: {
  athlete: CoachAthleteProfile;
  today: string;
  /** Both load on their own: the emergency contact never waits for them. */
  attendance: React.ReactNode;
  documents: React.ReactNode;
}) {
  return (
    <>
      <EmergencyCard emergency={athlete.emergency} emptyText={NO_EMERGENCY_TEXT} />
      <HealthCard health={athlete.health} today={today} />
      <GroupCard groups={athlete.groups} attendance={attendance} />
      {documents}
      <ContactCard contact={athlete.contact} />
    </>
  );
}

export function CoachAthleteProfileView({
  athlete,
  tab,
  children,
}: {
  athlete: CoachAthleteProfile;
  tab: CoachAthleteTab;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-4 md:gap-6">
      <ProfileHeader athlete={athlete} />
      <SegmentedLinks
        label="Secciones de la deportista"
        items={COACH_ATHLETE_TABS.map(({ value, label }) => ({
          label,
          href: coachAthletePath(athlete.id, value),
          current: tab === value,
        }))}
      />
      {children}
    </div>
  );
}
