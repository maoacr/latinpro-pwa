import { cn } from "cn";
import Link from "next/link";

import {
  type ProfileTab,
  athleteActionPath,
  athleteProfilePath,
} from "@/lib/athletes/filters";
import type { DisciplineOption } from "@/lib/athletes/list";
import { formatEffectiveDate } from "@/lib/athletes/level-history";
import type { AthleteProfile, LevelHistoryEntry, ProfileEnrollment } from "@/lib/athletes/profile";
import {
  DOC_TYPE_NAME,
  type DetailsFormValues,
  type EnrollmentFormValues,
  type ProfileActionResult,
  STATUS_LABEL,
} from "@/lib/athletes/profile-schema";
import { MODALITY_LABEL } from "@/lib/athletes/schema";
import { statusReasonText } from "@/lib/athletes/status-reasons";

import { shellCyanText } from "@/components/app-shell/shell-styles";

import { CancelScheduledChange } from "./cancel-scheduled-change";
import { AddEnrollmentForm, DetailsForm } from "./profile-forms";
import {
  adminFocus,
  listDivider,
  pageTitle,
  rowMeta,
  rowName,
  sectionCard,
  segmentItem,
  segmentTrack,
} from "./styles";

/*
 * "Admin · movil|tablet|escritorio · deportista perfil" (S8): header card (initials,
 * name, status, level and discipline chips), tabs and the "Datos" rows. Only the tabs
 * whose data exists today are rendered: "Datos" and "Plan y nivel" (Pagos, Asistencia,
 * Salud, Documentos, Términos and Personalizados come with their modules). The
 * designed "Acudiente", "Grupo" and health rows are left out for the same reason.
 *
 * S10: the status reason reads as its label ("Lesión"…) or the text of "Otro"; "Plan y
 * nivel" shows each enrollment's current level and the "Historial de nivel" (no
 * artboard: built from the profile's row pattern) with scheduled entries labelled
 * "Programado".
 *
 * S11: each "Programado" entry offers "Cancelar cambio" with a confirmation.
 */

export const PROFILE_TABS: ReadonlyArray<{ tab: ProfileTab; label: string }> = [
  { tab: "datos", label: "Datos" },
  { tab: "plan", label: "Plan y nivel" },
  { tab: "pagos", label: "Pagos" },
];

export const RETIRE_ROW_TEXT = "Desactiva el acceso y conserva los pagos";
export const INACTIVATE_ROW_TEXT = "Desactiva el acceso hasta que la reactives";
export const REACTIVATE_ROW_TEXT = "Se restablece el acceso";
export const NO_ENROLLMENTS = "Sin disciplina asignada";
export const SCHEDULED = "Programado";
export const INITIAL_ENTRY = "Registro inicial";

function initials(profile: AthleteProfile) {
  return `${profile.firstName.charAt(0)}${profile.firstSurname.charAt(0)}`.toUpperCase();
}

export function enrollmentTitle(enrollment: Pick<ProfileEnrollment, "modality" | "level">) {
  return enrollment.modality === "competitive" && enrollment.level !== null
    ? `Nivel ${enrollment.level}`
    : MODALITY_LABEL[enrollment.modality];
}

const chip =
  "inline-flex h-7.5 items-center rounded-full border border-primary-foreground/18 bg-primary-foreground/6 px-3 text-[0.8125rem] leading-[normal] font-semibold";

function StatusChip({ status }: { status: AthleteProfile["status"] }) {
  return (
    <span
      className={cn(
        chip,
        status === "active"
          ? cn("border-accent/40 bg-accent/12", shellCyanText)
          : "border-[color-mix(in_srgb,var(--destructive-text)_45%,transparent)] bg-destructive/18 text-foreground",
      )}
    >
      {STATUS_LABEL[status]}
    </span>
  );
}

function ProfileHeader({ profile, name }: { profile: AthleteProfile; name: string }) {
  const disciplines = [...new Set(profile.enrollments.map((enrollment) => enrollment.discipline))];
  return (
    <section className={cn(sectionCard, "flex items-center gap-4 md:gap-4")} aria-label="Deportista">
      <span
        aria-hidden="true"
        className="flex size-16 shrink-0 items-center justify-center rounded-full bg-secondary text-xl font-bold text-foreground"
      >
        {initials(profile)}
      </span>
      <div className="flex min-w-0 flex-col gap-2">
        <h3 className="m-0 text-lg leading-[normal] font-bold">{name}</h3>
        <ul aria-label="Estado y plan" className="m-0 flex list-none flex-wrap gap-2 p-0">
          <li>
            <StatusChip status={profile.status} />
          </li>
          {profile.enrollments.map((enrollment) => (
            <li key={enrollment.id}>
              <span className={chip}>{enrollmentTitle(enrollment)}</span>
            </li>
          ))}
          {disciplines.map((discipline) => (
            <li key={discipline}>
              <span className={chip}>{discipline}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function ProfileTabs({ id, current }: { id: string; current: ProfileTab }) {
  return (
    <nav aria-label="Secciones del perfil">
      <ul className={cn(segmentTrack, "m-0 w-full list-none")}>
        {PROFILE_TABS.map(({ tab, label }) => (
          <li key={tab}>
            <Link
              href={athleteProfilePath(id, tab)}
              aria-current={current === tab ? "page" : undefined}
              className={segmentItem(current === tab)}
            >
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

const rowItem = cn("flex items-center justify-between gap-4 py-4 first:pt-0 last:pb-0", listDivider);

/** "Documento · Cargado por el club / Tarjeta de identidad · 1072345678". */
function InfoRow({ label, tag, value }: { label: string; tag: string; value: string }) {
  return (
    <li className={cn(rowItem, "flex-col items-stretch gap-1")}>
      <div className="flex items-center justify-between gap-2">
        <p className={rowMeta}>{label}</p>
        <span className="text-xs leading-[normal] font-medium text-muted-foreground">{tag}</span>
      </div>
      <p className={cn(rowName, "break-words")}>{value}</p>
    </li>
  );
}

/** "Retirar deportista / Desactiva el acceso y conserva los pagos · Retirar". */
function ActionRow({
  title,
  meta,
  action,
}: {
  title: string;
  meta: string;
  action: { href: string; label: string; hint: string };
}) {
  return (
    <li className={rowItem}>
      <div className="flex min-w-0 flex-col gap-1">
        <p className={rowName}>{title}</p>
        <p className={rowMeta}>{meta}</p>
      </div>
      <Link
        href={action.href}
        aria-label={`${action.label} ${action.hint}`}
        className={cn("shrink-0 text-[0.9375rem] font-semibold no-underline", shellCyanText, adminFocus)}
      >
        {action.label}
      </Link>
    </li>
  );
}

function DatosTab({
  profile,
  updateDetails,
}: {
  profile: AthleteProfile;
  updateDetails: (values: DetailsFormValues) => Promise<ProfileActionResult>;
}) {
  const { status } = profile;
  return (
    <>
      <section className={sectionCard} aria-label="Datos">
        <ul className="m-0 list-none p-0">
          <InfoRow
            label="Documento"
            tag="Cargado por el club"
            value={`${DOC_TYPE_NAME[profile.docType]} · ${profile.docNumber}`}
          />
          <InfoRow label="Usuario" tag="Generado automáticamente" value={profile.username} />
          {status !== "active" ? (
            <InfoRow
              label={status === "retired" ? "Motivo del retiro" : "Motivo de la inactivación"}
              tag={STATUS_LABEL[status]}
              value={statusReasonText(profile.statusReasonKind, profile.statusReason)}
            />
          ) : null}
          <ActionRow
            title="Cambiar nivel o modalidad"
            meta="Se registra en el historial"
            action={{ href: athleteProfilePath(profile.id, "plan"), label: "Ver", hint: "plan y nivel" }}
          />
          {status === "active" ? (
            <ActionRow
              title="Pasar a Inactiva"
              meta={INACTIVATE_ROW_TEXT}
              action={{
                href: athleteActionPath(profile.id, "inactivar"),
                label: "Inactivar",
                hint: "a la deportista",
              }}
            />
          ) : (
            <ActionRow
              title="Reactivar deportista"
              meta={REACTIVATE_ROW_TEXT}
              action={{
                href: athleteActionPath(profile.id, "reactivar"),
                label: "Reactivar",
                hint: "a la deportista",
              }}
            />
          )}
          {status !== "retired" ? (
            <ActionRow
              title="Retirar deportista"
              meta={RETIRE_ROW_TEXT}
              action={{
                href: athleteActionPath(profile.id, "retirar"),
                label: "Retirar",
                hint: "a la deportista",
              }}
            />
          ) : null}
        </ul>
      </section>
      <DetailsForm
        initial={{
          firstName: profile.firstName,
          secondName: profile.secondName ?? "",
          firstSurname: profile.firstSurname,
          secondSurname: profile.secondSurname ?? "",
          isAdult: !profile.isMinor,
        }}
        action={updateDetails}
      />
    </>
  );
}

type CancelScheduled = (entryId: string) => Promise<ProfileActionResult>;

/**
 * "Historial de nivel": date, modality, level and who; future entries "Programado"
 * with "Cancelar cambio" (S11).
 */
function LevelHistory({
  entries,
  cancelScheduledChange,
}: {
  entries: LevelHistoryEntry[];
  cancelScheduledChange: CancelScheduled;
}) {
  if (!entries.length) return null;
  return (
    <section className={sectionCard} aria-labelledby="historial-de-nivel">
      <h3 id="historial-de-nivel" className="m-0 mb-6 text-lg leading-[normal] font-bold">
        Historial de nivel
      </h3>
      <ul className="m-0 list-none p-0">
        {entries.map((entry) => (
          <li key={entry.id} className={rowItem}>
            <div className="flex min-w-0 flex-col gap-1">
              <p className={rowName}>{`${enrollmentTitle(entry)} · ${entry.discipline}`}</p>
              <p className={rowMeta}>
                {`${MODALITY_LABEL[entry.modality]} · Desde ${formatEffectiveDate(entry.effectiveFrom)} · ${entry.author ?? INITIAL_ENTRY}`}
              </p>
            </div>
            {entry.scheduled ? (
              <div className="flex shrink-0 flex-col items-end gap-2">
                <span className={chip}>{SCHEDULED}</span>
                <CancelScheduledChange
                  entryId={entry.id}
                  label={`${enrollmentTitle(entry)} · ${entry.discipline}`}
                  date={formatEffectiveDate(entry.effectiveFrom)}
                  action={cancelScheduledChange}
                />
              </div>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}

function PlanTab({
  profile,
  disciplines,
  addEnrollment,
  cancelScheduledChange,
}: {
  profile: AthleteProfile;
  disciplines: DisciplineOption[];
  addEnrollment: (values: EnrollmentFormValues) => Promise<ProfileActionResult>;
  cancelScheduledChange: CancelScheduled;
}) {
  return (
    <>
      <section className={sectionCard} aria-label="Plan y nivel">
        {profile.enrollments.length ? (
          <ul className="m-0 list-none p-0">
            {profile.enrollments.map((enrollment) => (
              <ActionRow
                key={enrollment.id}
                title={`${enrollmentTitle(enrollment)} · ${enrollment.discipline}`}
                meta={MODALITY_LABEL[enrollment.modality]}
                action={{
                  href: athleteActionPath(profile.id, "nivel", enrollment.id),
                  label: "Cambiar",
                  hint: `${enrollmentTitle(enrollment)} · ${enrollment.discipline}`,
                }}
              />
            ))}
          </ul>
        ) : (
          <p className={cn(rowMeta, "text-center")}>{NO_ENROLLMENTS}</p>
        )}
      </section>
      <LevelHistory entries={profile.levelHistory} cancelScheduledChange={cancelScheduledChange} />
      <AddEnrollmentForm disciplines={disciplines} action={addEnrollment} />
    </>
  );
}

export function AthleteProfileView({
  profile,
  name,
  tab,
  disciplines,
  updateDetails,
  addEnrollment,
  cancelScheduledChange,
  payments,
}: {
  payments?: React.ReactNode;
  profile: AthleteProfile;
  name: string;
  tab: ProfileTab;
  disciplines: DisciplineOption[];
  updateDetails: (values: DetailsFormValues) => Promise<ProfileActionResult>;
  addEnrollment: (values: EnrollmentFormValues) => Promise<ProfileActionResult>;
  cancelScheduledChange: CancelScheduled;
}) {
  return (
    <div className="flex flex-col gap-6">
      <h2 className={pageTitle}>Perfil</h2>
      <ProfileHeader profile={profile} name={name} />
      <ProfileTabs id={profile.id} current={tab} />
      {tab === "pagos" ? (
        payments
      ) : tab === "plan" ? (
        <PlanTab
          profile={profile}
          disciplines={disciplines}
          addEnrollment={addEnrollment}
          cancelScheduledChange={cancelScheduledChange}
        />
      ) : (
        <DatosTab profile={profile} updateDetails={updateDetails} />
      )}
    </div>
  );
}

/** Title + subtitle of the profile sub-screens ("Cambiar nivel", "Retirar deportista"…). */
export function ProfileScreenTitle({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <div>
      <h2 className={pageTitle}>{title}</h2>
      {subtitle ? (
        <p className="m-0 mt-2 text-[0.9375rem] leading-[1.55] font-medium text-foreground">{subtitle}</p>
      ) : null}
    </div>
  );
}
