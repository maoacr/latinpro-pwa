import { cn } from "cn";
import Link from "@/components/navigation/app-link";

import { pageSubtitle, primaryButton, secondaryButton, warningNote } from "@/components/admin/athletes/styles";
import { shellCyanText, shellDangerText, shellFocus } from "@/components/app-shell/shell-styles";
import { TurnOnNote } from "@/components/notices/turn-on-note";
import { LOCKED_ACCOUNTS_PATH } from "@/lib/admins/paths";
import { ATHLETES_PATH, NEW_ATHLETE_PATH, athleteProfilePath } from "@/lib/athletes/filters";
import { ADMIN_ATTENDANCE_PATH } from "@/lib/attendance/classes";
import { type LockedAccounts, lockedCountText, networksText } from "@/lib/auth/account-lock";
import {
  ALERT_KINDS,
  type AlertAthlete,
  type AlertKind,
  alertText,
  mismatchText,
  toConfirmText,
  todayDetail,
  todayValue,
  withoutCoachText,
} from "@/lib/home/admin";
import type { AdminHomeData } from "@/lib/home/admin-data";
import { ADMIN_PERSONALIZED } from "@/lib/personalized/paths";
import { ADMIN_PAYMENTS_PATH, adminPaymentsHref, parseAdminFilters } from "@/lib/payments/admin";

import { awardText, buttonGrid, cardLabel, indicator, indicatorValue } from "./styles";

/*
 * "Admin · movil|tablet|escritorio · inicio" (brief 6.1): four indicators, each leading to
 * its section, the notes that ask for something and the two shortcuts. The notes of
 * documents about to expire and of a clash in a room are not shown: documents do not
 * expire, and there are no rooms or clashes (ADR-0036, L65). The alerts of the brief about
 * athletes use the same note and open to say who they are; the one of the locked accounts (L97)
 * goes to their screen, because they open there, and so does the one of the personalized classes that wait
 * for a coach (L109).
 */

export const ADMIN_HOME_SUBTITLE = "Resumen de la academia hoy.";

function Indicator({
  href,
  label,
  value,
  detail,
  tone,
}: {
  href: string;
  label: string;
  value: string;
  detail?: string | null;
  tone?: string;
}) {
  return (
    <li>
      <Link href={href} className={cn(indicator, "h-full")}>
        <span className={cardLabel}>{label}</span>
        <span className={cn(indicatorValue, tone)}>{value}</span>
        {detail ? <span className={cardLabel}>{detail}</span> : null}
      </Link>
    </li>
  );
}

function AthleteAlert({ kind, athletes }: { kind: AlertKind; athletes: readonly AlertAthlete[] }) {
  return (
    <details className={warningNote}>
      <summary className={cn("hit-44 cursor-pointer rounded-inner", shellFocus)}>{alertText(kind, athletes.length)}</summary>
      <ul className="m-0 mt-2 max-h-80 list-none overflow-y-auto p-0">
        {athletes.map((athlete) => (
          <li key={athlete.id}>
            <Link
              href={athleteProfilePath(athlete.id, kind === "withoutPlan" ? "plan" : "datos")}
              className={cn("inline-flex min-h-11 items-center rounded-inner text-foreground underline underline-offset-4", shellFocus)}
            >
              {athlete.name}
            </Link>
            {kind === "minorMismatch" ? <span className="block">{mismatchText(athlete)}</span> : null}
          </li>
        ))}
      </ul>
    </details>
  );
}

/** A note with the screen where it is solved. */
function LinkedNote({ text, href, link, label }: { text: string; href: string; link: string; label: string }) {
  return (
    <div className={cn(warningNote, "flex items-center justify-between gap-3")}>
      <p className="m-0">{text}</p>
      <Link href={href} aria-label={label} className={cn("hit-44 shrink-0 rounded-inner text-foreground underline underline-offset-4", shellFocus)}>
        {link}
      </Link>
    </div>
  );
}

/** What failed attempts lock now; null when nothing is. */
function LockedNote({ locked }: { locked: LockedAccounts }) {
  const count = locked.accounts.length;
  const networks = networksText(locked.networks);
  if (!count && !networks) return null;
  return (
    <LinkedNote
      text={[count ? lockedCountText(count) : null, networks ? `${networks}.` : null].filter(Boolean).join(" ")}
      href={LOCKED_ACCOUNTS_PATH}
      link="Ver"
      label="Ver las cuentas bloqueadas"
    />
  );
}

export function AdminHome({ data }: { data: AdminHomeData }) {
  const { activeAthletes, toConfirm, overdue, today, alerts, locked } = data;
  const unassigned = withoutCoachText(data.withoutCoach, data.date);
  const alertKinds = ALERT_KINDS.filter((kind) => alerts[kind].length > 0);
  const isLocked = locked.accounts.length > 0 || locked.networks.count > 0;

  return (
    <div className="flex flex-col gap-section">
      <TurnOnNote role="admin" />
      <p className={cn(pageSubtitle, "mt-0")}>{ADMIN_HOME_SUBTITLE}</p>
      <ul aria-label="Indicadores" className="m-0 grid list-none gap-stack p-0 md:grid-cols-2">
        <Indicator href={ATHLETES_PATH} label="Deportistas activas" value={String(activeAthletes)} />
        <Indicator
          href={ADMIN_PAYMENTS_PATH}
          label="Por confirmar"
          value={String(toConfirm)}
          tone={toConfirm > 0 ? awardText : undefined}
        />
        <Indicator
          href={adminPaymentsHref(parseAdminFilters({}), { overdue: true })}
          label="Pagos vencidos"
          value={String(overdue)}
          tone={overdue > 0 ? shellDangerText : undefined}
        />
        <Indicator
          href={ADMIN_ATTENDANCE_PATH}
          label="Asistencia de hoy"
          value={todayValue(today)}
          detail={todayDetail(today)}
          tone={today.share === null ? undefined : shellCyanText}
        />
      </ul>
      {toConfirm > 0 || unassigned || isLocked || alertKinds.length > 0 ? (
        <section aria-label="Avisos" className="flex flex-col gap-stack">
          {toConfirm > 0 ? <p className={cn("m-0", warningNote)}>{toConfirmText(toConfirm)}</p> : null}
          {unassigned ? (
            <LinkedNote text={unassigned} href={ADMIN_PERSONALIZED.list} link="Asignar" label="Asignar entrenador a las clases personalizadas" />
          ) : null}
          <LockedNote locked={locked} />
          {alertKinds.map((kind) => (
            <AthleteAlert key={kind} kind={kind} athletes={alerts[kind]} />
          ))}
        </section>
      ) : null}
      <div className={cn(buttonGrid, "md:flex")}>
        <Link href={ADMIN_PAYMENTS_PATH} className={primaryButton}>
          Confirmar pagos
        </Link>
        <Link href={NEW_ATHLETE_PATH} className={secondaryButton}>
          Nueva deportista
        </Link>
      </div>
    </div>
  );
}
