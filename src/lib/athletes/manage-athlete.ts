import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database, Json } from "@/lib/supabase/database.types";

import { type AthleteClients, callerIsActiveAdmin, disciplinesAreActive } from "./create-athlete";
import type { AthleteStatus } from "./filters";
import {
  type ProfileActionResult,
  parseDetailsForm,
  parseEnrollmentChange,
  parseEnrollmentForm,
  parseInactivateForm,
  parseRetireForm,
  profileFieldErrors,
} from "./profile-schema";
import { ATHLETE_MESSAGES, UUID } from "./schema";

/*
 * Admin athlete profile operations (S8; ADR-0006, ADR-0009, ADR-0014, ADR-0036).
 *
 * Every operation:
 * 1. requires an active admin (session client + her own row, RLS) and never acts on
 *    the admin's own row;
 * 2. loads the target with the service role and answers not-found unless it is an
 *    athlete;
 * 3. validates the input with the same schema as the form;
 * 4. writes one statement with the service role, then an `audit_log` row with the
 *    admin as actor (profiles has no audit trigger; the enrollments trigger audits
 *    the row too, but without the actor because the service role has no auth.uid()).
 *    When the audit row cannot be written the change is undone, so no change is left
 *    without its audit row.
 *
 * A non-active athlete cannot sign in (the login rejects her) and the proxy signs out
 * her open sessions on the next request (S4).
 *
 * Status transitions: active -> inactive ("Pasar a Inactiva"), active | inactive ->
 * retired ("Retirar"), inactive | retired -> active ("Reactivar"). Updates are
 * conditional on the status read, so a concurrent change answers `conflict`.
 *
 * TODO(ADR-0014, ADR-0033): retiring deletes the athlete's documents immediately
 * once the documents module exists.
 */

type Client = SupabaseClient<Database>;
type Result = ProfileActionResult;

const ERROR: Result = { status: "error" };
const FORBIDDEN: Result = { status: "forbidden" };
const NOT_FOUND: Result = { status: "not-found" };
const CONFLICT: Result = { status: "conflict" };
const SAVED: Result = { status: "saved" };

const TARGET_COLUMNS =
  "id, role, status, status_reason, first_name, second_name, first_surname, second_surname, is_minor";

type Target = {
  id: string;
  role: string;
  status: AthleteStatus;
  status_reason: string | null;
  first_name: string;
  second_name: string | null;
  first_surname: string;
  second_surname: string | null;
  is_minor: boolean;
};

type Allowed = { actorId: string; target: Target };

function logError(context: string, error: unknown) {
  const message =
    error && typeof error === "object" && "message" in error
      ? String((error as { message: unknown }).message)
      : String(error);
  const code =
    error && typeof error === "object" && "code" in error ? ` [${String((error as { code: unknown }).code)}]` : "";
  console.error(`manageAthlete: ${context}${code}: ${message}`);
}

function isUniqueViolation(error: { code?: string; message: string }, constraint: string) {
  return error.code === "23505" && error.message.includes(constraint);
}

/** Caller is an active admin acting on another account that is an athlete. */
async function authorize(clients: AthleteClients, athleteId: string): Promise<Allowed | Result> {
  const actorId = await callerIsActiveAdmin(clients.session);
  if (!actorId) return FORBIDDEN;
  if (athleteId === actorId) return FORBIDDEN;
  if (!UUID.test(athleteId)) return NOT_FOUND;

  const { data, error } = await clients.admin
    .from("profiles")
    .select(TARGET_COLUMNS)
    .eq("id", athleteId)
    .eq("role", "athlete")
    .maybeSingle();
  if (error) throw error;
  const target = data as Target | null;
  if (!target || target.role !== "athlete") return NOT_FOUND;
  return { actorId, target };
}

function isAllowed(value: Allowed | Result): value is Allowed {
  return "actorId" in value;
}

async function audit(
  admin: Client,
  actorId: string,
  action: string,
  athleteId: string,
  details: Record<string, Json>,
): Promise<boolean> {
  const { error } = await admin.from("audit_log").insert({
    actor_id: actorId,
    action,
    entity: "profiles",
    entity_id: athleteId,
    details,
  });
  if (error) logError(`audit ${action}`, error);
  return !error;
}

/** Runs an operation after the access checks; unexpected failures answer error. */
async function guarded(
  context: string,
  clients: AthleteClients,
  athleteId: string,
  run: (allowed: Allowed) => Promise<Result>,
): Promise<Result> {
  try {
    const allowed = await authorize(clients, athleteId);
    if (!isAllowed(allowed)) return allowed;
    return await run(allowed);
  } catch (error) {
    logError(context, error);
    return ERROR;
  }
}

type ProfileUpdate = Database["public"]["Tables"]["profiles"]["Update"];

/** Conditional profile update; true when exactly the target row changed. */
async function updateProfile(
  admin: Client,
  target: Target,
  values: ProfileUpdate,
  onlyIfStatus?: AthleteStatus,
): Promise<"updated" | "missed" | "failed"> {
  let query = admin.from("profiles").update(values).eq("id", target.id).eq("role", "athlete");
  if (onlyIfStatus) query = query.eq("status", onlyIfStatus);
  const { data, error } = await query.select("id");
  if (error) {
    logError("profile update", error);
    return "failed";
  }
  return data && data.length ? "updated" : "missed";
}

function namesOf(target: Target) {
  return {
    first_name: target.first_name,
    second_name: target.second_name,
    first_surname: target.first_surname,
    second_surname: target.second_surname,
    is_minor: target.is_minor,
  };
}

/** Edits names and "Es adulta" (never username or document, ADR-0006). */
export function updateAthleteDetails(
  athleteId: string,
  values: unknown,
  clients: AthleteClients,
): Promise<Result> {
  return guarded("details", clients, athleteId, async ({ actorId, target }) => {
    const parsed = parseDetailsForm(values);
    if (!parsed.success) return { status: "invalid", fieldErrors: profileFieldErrors(parsed.error) };
    const input = parsed.data;
    const next = {
      first_name: input.firstName,
      second_name: input.secondName,
      first_surname: input.firstSurname,
      second_surname: input.secondSurname,
      is_minor: !input.isAdult,
    };
    const previous = namesOf(target);

    const updated = await updateProfile(clients.admin, target, next);
    if (updated === "failed") return ERROR;
    if (updated === "missed") return NOT_FOUND;

    if (!(await audit(clients.admin, actorId, "athlete.updated", athleteId, { old: previous, new: next }))) {
      await updateProfile(clients.admin, target, previous);
      return ERROR;
    }
    return SAVED;
  });
}

/** Adds an enrollment, e.g. the second modality (one per discipline + modality). */
export function addEnrollment(
  athleteId: string,
  values: unknown,
  clients: AthleteClients,
): Promise<Result> {
  return guarded("add enrollment", clients, athleteId, async ({ actorId }) => {
    const parsed = parseEnrollmentForm(values);
    if (!parsed.success) return { status: "invalid", fieldErrors: profileFieldErrors(parsed.error) };
    const input = parsed.data;
    if (!(await disciplinesAreActive(clients.admin, [input.disciplineId]))) {
      return { status: "invalid", fieldErrors: { disciplineId: ATHLETE_MESSAGES.disciplineInactive } };
    }

    const row = {
      athlete_id: athleteId,
      discipline_id: input.disciplineId,
      modality: input.modality,
      level: input.level,
    };
    const inserted = await clients.admin.from("enrollments").insert(row).select("id").single();
    if (inserted.error || !inserted.data) {
      if (inserted.error && isUniqueViolation(inserted.error, "enrollments_unique")) {
        return { status: "duplicate" };
      }
      logError("enrollment insert", inserted.error ?? "no row");
      return ERROR;
    }
    const enrollmentId = inserted.data.id;

    const audited = await audit(clients.admin, actorId, "athlete.enrollment_added", athleteId, {
      enrollment_id: enrollmentId,
      discipline_id: input.disciplineId,
      modality: input.modality,
      level: input.level,
    });
    if (!audited) {
      const removed = await clients.admin.from("enrollments").delete().eq("id", enrollmentId);
      if (removed.error) logError(`undo enrollment ${enrollmentId}`, removed.error);
      return ERROR;
    }
    return SAVED;
  });
}

/** Changes the modality and/or level of one enrollment of the athlete. */
export function changeEnrollment(
  athleteId: string,
  enrollmentId: string,
  values: unknown,
  clients: AthleteClients,
): Promise<Result> {
  return guarded("change enrollment", clients, athleteId, async ({ actorId }) => {
    if (!UUID.test(enrollmentId)) return NOT_FOUND;
    const parsed = parseEnrollmentChange(values);
    if (!parsed.success) return { status: "invalid", fieldErrors: profileFieldErrors(parsed.error) };
    const next = parsed.data;

    const { data: current, error } = await clients.admin
      .from("enrollments")
      .select("id, discipline_id, modality, level")
      .eq("id", enrollmentId)
      .eq("athlete_id", athleteId)
      .maybeSingle();
    if (error) throw error;
    if (!current) return NOT_FOUND;
    if (current.modality === next.modality && current.level === next.level) return SAVED;

    const update = (values: { modality: typeof next.modality; level: number | null }) =>
      clients.admin
        .from("enrollments")
        .update(values)
        .eq("id", enrollmentId)
        .eq("athlete_id", athleteId);

    const updated = await update({ modality: next.modality, level: next.level });
    if (updated.error) {
      if (isUniqueViolation(updated.error, "enrollments_unique")) return { status: "duplicate" };
      logError("enrollment update", updated.error);
      return ERROR;
    }

    const previous = { modality: current.modality, level: current.level };
    const audited = await audit(clients.admin, actorId, "athlete.enrollment_changed", athleteId, {
      enrollment_id: enrollmentId,
      discipline_id: current.discipline_id,
      old: previous,
      new: { modality: next.modality, level: next.level },
    });
    if (!audited) {
      const restored = await update(previous);
      if (restored.error) logError(`undo enrollment ${enrollmentId}`, restored.error);
      return ERROR;
    }
    return SAVED;
  });
}

async function changeStatus(
  clients: AthleteClients,
  { actorId, target }: Allowed,
  next: { status: AthleteStatus; reason: string | null },
  action: string,
): Promise<Result> {
  const updated = await updateProfile(
    clients.admin,
    target,
    { status: next.status, status_reason: next.reason },
    target.status,
  );
  if (updated === "failed") return ERROR;
  if (updated === "missed") return CONFLICT;

  const details: Record<string, Json> =
    next.status === "active"
      ? { previous_status: target.status, previous_reason: target.status_reason }
      : { previous_status: target.status, reason: next.reason };
  if (!(await audit(clients.admin, actorId, action, target.id, details))) {
    await updateProfile(
      clients.admin,
      target,
      { status: target.status, status_reason: target.status_reason },
      next.status,
    );
    return ERROR;
  }
  return SAVED;
}

/** "Pasar a Inactiva": active -> inactive with a required reason (ADR-0036). */
export function inactivateAthlete(
  athleteId: string,
  values: unknown,
  clients: AthleteClients,
): Promise<Result> {
  return guarded("inactivate", clients, athleteId, async (allowed) => {
    const parsed = parseInactivateForm(values);
    if (!parsed.success) return { status: "invalid", fieldErrors: profileFieldErrors(parsed.error) };
    if (allowed.target.status !== "active") return CONFLICT;
    return changeStatus(clients, allowed, { status: "inactive", reason: parsed.data.reason }, "athlete.inactivated");
  });
}

/** "Retirar": active | inactive -> retired, reason + typed confirmation (ADR-0036). */
export function retireAthlete(
  athleteId: string,
  values: unknown,
  clients: AthleteClients,
): Promise<Result> {
  return guarded("retire", clients, athleteId, async (allowed) => {
    const parsed = parseRetireForm(values);
    if (!parsed.success) return { status: "invalid", fieldErrors: profileFieldErrors(parsed.error) };
    if (allowed.target.status === "retired") return CONFLICT;
    return changeStatus(clients, allowed, { status: "retired", reason: parsed.data.reason }, "athlete.retired");
  });
}

/** "Reactivar": inactive | retired -> active; the reason is cleared (ADR-0036). */
export function reactivateAthlete(athleteId: string, clients: AthleteClients): Promise<Result> {
  return guarded("reactivate", clients, athleteId, async (allowed) => {
    if (allowed.target.status === "active") return CONFLICT;
    return changeStatus(clients, allowed, { status: "active", reason: null }, "athlete.reactivated");
  });
}
