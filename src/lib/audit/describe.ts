import * as academy from "./describe-academy";
import * as money from "./describe-money";
import * as people from "./describe-people";
import type { AuditLine, Describer } from "./lines";
import type { AuditPage, AuditStep } from "./step";
import { type AuditContext, moment, name } from "./values";

/*
 * The audit log in words (ADR-0036, L99): "Andrea Silva cambió el nivel", about whom, when, and
 * the value before and after. Only the values written here are shown: a new table or action of
 * the log appears as "hizo un cambio", without values, until somebody decides what it says.
 */

export type AuditEntry = {
  id: number;
  title: string;
  /** Whom or what it is about; null when it is the same person, or nobody. */
  about: string | null;
  when: string;
  lines: AuditLine[];
};

/** By the theme that public.audit_entries() gives to the rows. */
const DESCRIBERS: Record<string, Describer> = {
  account: people.accounts,
  personal_data: people.personalData,
  level: people.levels,
  athlete_group_memberships: people.memberships,
  payments: money.payments,
  monthly_charges: money.charges,
  plan_selections: money.plans,
  packages: money.packages,
  personalized_tiers: money.bundles,
  unit_price: money.unitPrice,
  breb_keys: money.brebKeys,
  group: academy.groups,
  hours: academy.hours,
  closure: academy.closures,
  attendance: academy.attendance,
  personalized_classes: academy.personalizedClasses,
  personalized_credit_entries: academy.credits,
  requested_documents: academy.requestedDocuments,
  documents: academy.documents,
  settings: academy.settings,
  disciplines: academy.disciplines,
};

export const SYSTEM = "El sistema";
export const DELETED_ACCOUNT = "Una cuenta eliminada";

const UNKNOWN: Describer = () => ({ did: "hizo un cambio" });

function describe(step: AuditStep, context: AuditContext): AuditEntry {
  const actor = step.actorId ? (context.names[step.actorId] ?? DELETED_ACCOUNT) : SYSTEM;
  const { did, person, about = null, lines = [] } = (DESCRIBERS[step.theme] ?? UNKNOWN)(step.changes, context);
  return {
    id: step.id,
    title: `${actor} ${did}`,
    about: person === step.actorId ? about : (name(person, context) ?? about),
    when: moment(step.at, context.today),
    lines: lines.filter((item) => item !== null),
  };
}

export function auditEntries({ entries, names, withoutLevels }: AuditPage, today: string): AuditEntry[] {
  const context: AuditContext = { names, withoutLevels: new Set(withoutLevels), today };
  return entries.map((step) => describe(step, context));
}
