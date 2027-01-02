import { cn } from "cn";
import Link from "@/components/navigation/app-link";

import { documentText } from "@/lib/accounts/document";
import {
  type ProfileTab,
  athleteActionPath,
  athleteProfilePath,
} from "@/lib/athletes/filters";
import { formatEffectiveDate } from "@/lib/athletes/level-history";
import type { AthleteProfile, LevelHistoryEntry, ProfileEnrollment } from "@/lib/athletes/profile";
import {
  type DetailsFormValues,
  type EnrollmentFormValues,
  type ProfileActionResult,
  STATUS_LABEL,
} from "@/lib/athletes/profile-schema";
import { type GroupOption, groupAdmits } from "@/lib/groups/options";
import { scheduleLabel } from "@/lib/groups/week";
import { statusReasonText } from "@/lib/athletes/status-reasons";
import { type AccountLock, type UnlockAction, lockText } from "@/lib/auth/account-lock";
import type { PlanSummary } from "@/lib/plans/plan-summary";
import { type DisciplineOption, MODALITY_LABEL, levelLabel, scopeLabel } from "@/lib/training/scope";

import { shellCyanText } from "@/components/app-shell/shell-styles";
import { AccountLockNote } from "@/components/admin/accounts/account-lock";
import { Avatar } from "@/components/photos/avatar";
import { initialsOf } from "@/lib/photos/photo";

import { SegmentTrack } from "../segment-track";
import { AthletePlan } from "./athlete-plan";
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
 * name, status, level and discipline chips), tabs and the "Datos" rows.
 *
 * "Salud" has a tab of its own and is not repeated under "Datos", as the artboard does: it is
 * sensitive data, read only when somebody opens it (ADR-0022). The designed "Acudiente" row is
 * in the card of athlete-record.tsx, with the rest of the people to call.
 *
 * S10: the status reason reads as its label ("Lesión"…) or the text of "Otro"; "Plan y
 * nivel" shows each enrollment's current level and the "Historial de nivel" (no
 * artboard: built from the profile's row pattern) with scheduled entries labelled
 * "Programado".
 *
 * S11: each "Programado" entry offers "Cancelar cambio" with a confirmation.
 *
 * P5: "Datos" has the designed "Grupo" row and "Plan y nivel" assigns or changes the
 * group of each enrollment (ADR-0037 L59).
 *
 * "Corregir documento" opens its own screen: the number is also her password (L86).
 *
 * When failed attempts keep her out, every tab says so, with "Desbloquear" (L97).
 *
 * "Plan y nivel" also shows the package she chose, read-only (ADR-0013).
 */

export const PROFILE_TABS: ReadonlyArray<{ tab: ProfileTab; label: string }> = [
  { tab: "datos", label: "Datos" },
  { tab: "salud", label: "Salud" },
  { tab: "plan", label: "Plan y nivel" },
  { tab: "pagos", label: "Pagos" },
  { tab: "asistencia", label: "Asistencia" },
  { tab: "personalizados", label: "Personalizados" },
  { tab: "documentos", label: "Documentos" },
  { tab: "terminos", label: "Términos" },
];

export const DOCUMENT_ROW_TEXT = "El tipo o el número, que también es su contraseña";
export const RETIRE_ROW_TEXT = "Desactiva el acceso y conserva los pagos";
export const INACTIVATE_ROW_TEXT = "Desactiva el acceso hasta que la reactives";
export const REACTIVATE_ROW_TEXT = "Se restablece el acceso";
export const NO_ENROLLMENTS = "Sin disciplina asignada";
export const NO_GROUP = "Sin grupo";
export const SCHEDULED = "Programado";
export const INITIAL_ENTRY = "Registro inicial";

/** "Nivel 2 tarde · Martes y jueves · 16:00". */
function groupText(group: GroupOption): string {
  return [group.name, scheduleLabel(group.slots)].filter(Boolean).join(" · ");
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

/** In every tab, so nobody has to look for it before publishing (ADR-0040). */
export const PHOTOS_ON = "Fotos: con permiso";
export const PHOTOS_OFF = "Fotos: sin permiso";
const PHOTOS_OFF_TONE =
  "border-award/40 bg-award/14 text-[color-mix(in_srgb,var(--award)_60%,var(--primary-foreground))]";

function ProfileHeader({
  profile,
  name,
  photoUrl,
  canPublish,
}: {
  profile: AthleteProfile;
  name: string;
  photoUrl: string | null;
  canPublish: boolean;
}) {
  const disciplines = [...new Set(profile.enrollments.map((enrollment) => enrollment.discipline))];
  return (
    <section className={cn(sectionCard, "flex items-center gap-4 md:gap-4")} aria-label="Deportista">
      <Avatar initials={initialsOf(profile.firstName, profile.firstSurname)} photoUrl={photoUrl} size="lg" />
      <div className="flex min-w-0 flex-col gap-2">
        <h3 className="m-0 text-lg leading-[normal] font-bold">{name}</h3>
        <ul aria-label="Estado y plan" className="m-0 flex list-none flex-wrap gap-2 p-0">
          <li>
            <StatusChip status={profile.status} />
          </li>
          {profile.enrollments
            .filter((enrollment) => enrollment.hasLevels)
            .map((enrollment) => (
              <li key={enrollment.id}>
                <span className={chip}>{levelLabel(enrollment)}</span>
              </li>
            ))}
          {disciplines.map((discipline) => (
            <li key={discipline}>
              <span className={chip}>{discipline}</span>
            </li>
          ))}
          <li>
            <span className={cn(chip, !canPublish && PHOTOS_OFF_TONE)}>{canPublish ? PHOTOS_ON : PHOTOS_OFF}</span>
          </li>
        </ul>
      </div>
    </section>
  );
}

function ProfileTabs({ id, current }: { id: string; current: ProfileTab }) {
  return (
    <nav aria-label="Secciones del perfil">
      <SegmentTrack as="ul" current={current} className={cn(segmentTrack, "m-0 w-full list-none")}>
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
      </SegmentTrack>
    </nav>
  );
}

export const rowItem = cn("flex items-center justify-between gap-4 py-4 first:pt-0 last:pb-0", listDivider);

/** "Documento · Cargado por el club / Tarjeta de identidad · 1072345678". */
export function InfoRow({ label, tag, value }: { label: string; tag: string; value: string }) {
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
export function ActionRow({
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
  lock,
  record,
  groups,
  updateDetails,
}: {
  profile: AthleteProfile;
  lock: AccountLock | null;
  record: React.ReactNode;
  groups: readonly GroupOption[];
  updateDetails: (values: DetailsFormValues) => Promise<ProfileActionResult>;
}) {
  const { status } = profile;
  return (
    <>
      {record}
      <section className={sectionCard} aria-label="Datos">
        <ul className="m-0 list-none p-0">
          <InfoRow
            label="Documento"
            tag="Cargado por el club"
            value={documentText(profile)}
          />
          <InfoRow label="Usuario" tag="Generado automáticamente" value={profile.username} />
          {lock ? <InfoRow label="Ingreso" tag="Intentos fallidos" value={lockText(lock)} /> : null}
          {groups.map((group) => (
            <InfoRow key={group.id} label="Grupo" tag="Cargado por el club" value={groupText(group)} />
          ))}
          {status !== "active" ? (
            <InfoRow
              label={status === "retired" ? "Motivo del retiro" : "Motivo de la inactivación"}
              tag={STATUS_LABEL[status]}
              value={statusReasonText(profile.statusReasonKind, profile.statusReason)}
            />
          ) : null}
          <ActionRow
            title="Corregir documento"
            meta={DOCUMENT_ROW_TEXT}
            action={{ href: athleteActionPath(profile.id, "documento"), label: "Corregir", hint: "documento" }}
          />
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
              <p className={rowName}>{scopeLabel(entry)}</p>
              <p className={rowMeta}>
                {[
                  entry.hasLevels ? MODALITY_LABEL[entry.modality] : null,
                  `Desde ${formatEffectiveDate(entry.effectiveFrom)}`,
                  entry.author ?? INITIAL_ENTRY,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            </div>
            {entry.scheduled ? (
              <div className="flex shrink-0 flex-col items-end gap-2">
                <span className={chip}>{SCHEDULED}</span>
                <CancelScheduledChange
                  entryId={entry.id}
                  label={scopeLabel(entry)}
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

/** The level of an enrollment and, under it, its group. */
function EnrollmentRows({
  profileId,
  enrollment,
  group,
}: {
  profileId: string;
  enrollment: ProfileEnrollment;
  group: GroupOption | undefined;
}) {
  const title = scopeLabel(enrollment);
  return (
    <>
      {enrollment.hasLevels ? (
        <ActionRow
          title={title}
          meta={MODALITY_LABEL[enrollment.modality]}
          action={{ href: athleteActionPath(profileId, "nivel", enrollment.id), label: "Cambiar", hint: title }}
        />
      ) : (
        <li className={rowItem}>
          <p className={rowName}>{title}</p>
        </li>
      )}
      <ActionRow
        title="Grupo"
        meta={group ? groupText(group) : NO_GROUP}
        action={{
          href: athleteActionPath(profileId, "grupo", enrollment.id),
          label: group ? "Cambiar" : "Asignar",
          hint: `grupo de ${title}`,
        }}
      />
    </>
  );
}

function PlanTab({
  profile,
  groups,
  plan,
  disciplines,
  addEnrollment,
  cancelScheduledChange,
}: {
  profile: AthleteProfile;
  groups: readonly GroupOption[];
  plan: PlanSummary | null;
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
              <EnrollmentRows
                key={enrollment.id}
                profileId={profile.id}
                enrollment={enrollment}
                group={groups.find((group) => groupAdmits(group, enrollment))}
              />
            ))}
          </ul>
        ) : (
          <p className={cn(rowMeta, "text-center")}>{NO_ENROLLMENTS}</p>
        )}
      </section>
      {plan ? <AthletePlan plan={plan} /> : null}
      <LevelHistory entries={profile.levelHistory} cancelScheduledChange={cancelScheduledChange} />
      <AddEnrollmentForm disciplines={disciplines} action={addEnrollment} />
    </>
  );
}

export function AthleteProfileView({
  profile,
  name,
  photoUrl,
  canPublish,
  lock,
  unlockAction,
  record,
  tab,
  groups,
  plan,
  disciplines,
  updateDetails,
  addEnrollment,
  cancelScheduledChange,
  children,
}: {
  /** Content of any other tab, when that is the open one. */
  children?: React.ReactNode;
  profile: AthleteProfile;
  name: string;
  /** Short-lived link to her photo; only she can change it (ADR-0035). */
  photoUrl: string | null;
  /** The academy has permission to publish her photos and videos. */
  canPublish: boolean;
  /** What keeps her from signing in; null when her account is not active. */
  lock: AccountLock | null;
  unlockAction: UnlockAction;
  /** Her contact data and the people to call, first in "Datos". */
  record?: React.ReactNode;
  tab: ProfileTab;
  /** Groups she is in today. */
  groups: readonly GroupOption[];
  /** The package she chose; only "Plan y nivel" needs it. */
  plan: PlanSummary | null;
  disciplines: DisciplineOption[];
  updateDetails: (values: DetailsFormValues) => Promise<ProfileActionResult>;
  addEnrollment: (values: EnrollmentFormValues) => Promise<ProfileActionResult>;
  cancelScheduledChange: CancelScheduled;
}) {
  return (
    <div className="flex flex-col gap-6">
      <h2 className={pageTitle}>Perfil</h2>
      <ProfileHeader profile={profile} name={name} photoUrl={photoUrl} canPublish={canPublish} />
      <AccountLockNote name={name} lock={lock} action={unlockAction} />
      <ProfileTabs id={profile.id} current={tab} />
      {tab === "plan" ? (
        <PlanTab
          profile={profile}
          groups={groups}
          plan={plan}
          disciplines={disciplines}
          addEnrollment={addEnrollment}
          cancelScheduledChange={cancelScheduledChange}
        />
      ) : tab === "datos" ? (
        <DatosTab profile={profile} lock={lock} record={record} groups={groups} updateDetails={updateDetails} />
      ) : (
        children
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
