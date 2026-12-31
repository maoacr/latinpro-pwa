import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import { deleteFilesOf } from "@/lib/documents/store";
import type { Database, Json } from "@/lib/supabase/database.types";
import type { Modality } from "@/lib/training/scope";

import { type AthleteClients, callerIsActiveAdmin, disciplinesAreActive } from "./create-athlete";
import type { AthleteStatus } from "./filters";
import { bogotaToday, currentEntry, isScheduled, registrationDate } from "./level-history";
import {
  type ProfileActionResult,
  type StatusReasonInput,
  effectiveFromBeforeRegistration,
  parseDetailsForm,
  parseEnrollmentChange,
  parseEnrollmentForm,
  parseGroupForm,
  parseInactivateForm,
  parseRetireForm,
  profileFieldErrors,
} from "./profile-schema";
import { ATHLETE_MESSAGES, UUID } from "./schema";
import type { StatusReasonKind } from "./status-reasons";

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
 * Level/modality changes (S10) are entries of `enrollment_level_history` with the
 * admin-chosen "Aplica desde" date; the database moves the enrollment to the current
 * entry (latest effective on or before today), so a future entry is a scheduled
 * change that leaves the current level as it is.
 *
 * S11: "Aplica desde" is never earlier than the athlete's registration date (the day
 * her profile was created; the database enforces it too), and a scheduled entry
 * ("Programado") is cancelled through public.cancel_scheduled_level_change() with the
 * admin's own session, which checks the admin, deletes the entry and audits it.
 *
 * Status reasons (S10) are `status_reason_kind` plus the free text of "Otro".
 *
 * `status_reason_kind` and `enrollment_level_history` are not in the generated
 * Database types yet (database.types.ts is regenerated separately): those queries
 * use the untyped client with the local row types below.
 *
 * Status transitions: active -> inactive ("Pasar a Inactiva"), active | inactive ->
 * retired ("Retirar"), inactive | retired -> active ("Reactivar"). Updates are
 * conditional on the status read, so a concurrent change answers `conflict`.
 *
 * Retiring deletes the athlete's documents immediately (ADR-0014, ADR-0033): the database
 * deletes their rows with the change of status, and here their files go right after.
 */

type Client = SupabaseClient<Database>;

/** Client for the S10 columns and table missing from the generated types. */
function untyped(client: Client): SupabaseClient {
  return client as unknown as SupabaseClient;
}
type Result = ProfileActionResult;

const ERROR: Result = { status: "error" };
const FORBIDDEN: Result = { status: "forbidden" };
const NOT_FOUND: Result = { status: "not-found" };
const CONFLICT: Result = { status: "conflict" };
const SAVED: Result = { status: "saved" };

const TARGET_COLUMNS =
  "id, role, status, status_reason, status_reason_kind, first_name, second_name, first_surname, second_surname, is_minor, created_at";

type Target = {
  id: string;
  role: string;
  status: AthleteStatus;
  status_reason: string | null;
  status_reason_kind: StatusReasonKind | null;
  first_name: string;
  second_name: string | null;
  first_surname: string;
  second_surname: string | null;
  is_minor: boolean;
  created_at?: string;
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

/** The database rule of S11: "Aplica desde" earlier than the registration date. */
function isRegistrationViolation(error: { code?: string; message: string }) {
  return error.code === "23514" && error.message.includes("registration date");
}

/** Caller is an active admin acting on another account that is an athlete. */
async function authorize(clients: AthleteClients, athleteId: string): Promise<Allowed | Result> {
  const actorId = await callerIsActiveAdmin(clients.session);
  if (!actorId) return FORBIDDEN;
  if (athleteId === actorId) return FORBIDDEN;
  if (!UUID.test(athleteId)) return NOT_FOUND;

  const { data, error } = await untyped(clients.admin)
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

type ProfileUpdate = Database["public"]["Tables"]["profiles"]["Update"] & {
  status_reason_kind?: StatusReasonKind | null;
};

/** Conditional profile update; true when exactly the target row changed. */
async function updateProfile(
  admin: Client,
  target: Target,
  values: ProfileUpdate,
  onlyIfStatus?: AthleteStatus,
): Promise<"updated" | "missed" | "failed"> {
  let query = untyped(admin).from("profiles").update(values).eq("id", target.id).eq("role", "athlete");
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

type HistoryRow = {
  id: string;
  modality: Modality;
  level: number | null;
  effective_from: string;
  created_at: string;
};

/** Current modality/level of the enrollment from its history (S10). */
async function currentLevel(
  admin: Client,
  enrollmentId: string,
  fallback: { modality: Modality; level: number | null },
) {
  const { data, error } = await untyped(admin)
    .from("enrollment_level_history")
    .select("id, modality, level, effective_from, created_at")
    .eq("enrollment_id", enrollmentId);
  if (error) throw error;
  const rows = (data ?? []) as HistoryRow[];
  const current = currentEntry(
    rows.map((row) => ({ ...row, effectiveFrom: row.effective_from, createdAt: row.created_at })),
    bogotaToday(),
  );
  return current ? { modality: current.modality, level: current.level } : fallback;
}

/** The athlete already holds this modality in the discipline (another enrollment). */
async function holdsModality(
  admin: Client,
  athleteId: string,
  enrollment: { id: string; discipline_id: string },
  modality: Modality,
): Promise<boolean> {
  const { data, error } = await admin
    .from("enrollments")
    .select("id")
    .eq("athlete_id", athleteId)
    .eq("discipline_id", enrollment.discipline_id)
    .eq("modality", modality);
  if (error) throw error;
  return (data ?? []).some((row) => row.id !== enrollment.id);
}

/**
 * Changes the modality and/or level of one enrollment from the "Aplica desde" date
 * (S10): records a history entry; the database applies it now when the date is today
 * or earlier, and keeps it scheduled otherwise.
 */
export function changeEnrollment(
  athleteId: string,
  enrollmentId: string,
  values: unknown,
  clients: AthleteClients,
): Promise<Result> {
  return guarded("change enrollment", clients, athleteId, async ({ actorId, target }) => {
    if (!UUID.test(enrollmentId)) return NOT_FOUND;
    const registeredOn = target.created_at ? registrationDate(target.created_at) : undefined;
    const parsed = parseEnrollmentChange(values, registeredOn);
    if (!parsed.success) return { status: "invalid", fieldErrors: profileFieldErrors(parsed.error) };
    const next = parsed.data;

    const { data: enrollment, error } = await clients.admin
      .from("enrollments")
      .select("id, discipline_id, modality, level")
      .eq("id", enrollmentId)
      .eq("athlete_id", athleteId)
      .maybeSingle();
    if (error) throw error;
    if (!enrollment) return NOT_FOUND;

    const previous = await currentLevel(clients.admin, enrollmentId, {
      modality: enrollment.modality,
      level: enrollment.level,
    });
    if (previous.modality === next.modality && previous.level === next.level) return SAVED;
    if (await holdsModality(clients.admin, athleteId, enrollment, next.modality)) {
      return { status: "duplicate" };
    }

    const inserted = await untyped(clients.admin)
      .from("enrollment_level_history")
      .insert({
        enrollment_id: enrollmentId,
        modality: next.modality,
        level: next.level,
        effective_from: next.effectiveFrom,
        created_by: actorId,
      })
      .select("id")
      .single();
    if (inserted.error || !inserted.data) {
      if (inserted.error && isUniqueViolation(inserted.error, "enrollments_unique")) {
        return { status: "duplicate" };
      }
      if (registeredOn && inserted.error && isRegistrationViolation(inserted.error)) {
        return { status: "invalid", fieldErrors: { effectiveFrom: effectiveFromBeforeRegistration(registeredOn) } };
      }
      logError("level history insert", inserted.error ?? "no row");
      return ERROR;
    }
    const historyId = (inserted.data as { id: string }).id;

    const audited = await audit(clients.admin, actorId, "athlete.enrollment_changed", athleteId, {
      enrollment_id: enrollmentId,
      discipline_id: enrollment.discipline_id,
      history_id: historyId,
      effective_from: next.effectiveFrom,
      old: previous,
      new: { modality: next.modality, level: next.level },
    });
    if (!audited) {
      const removed = await untyped(clients.admin).from("enrollment_level_history").delete().eq("id", historyId);
      if (removed.error) logError(`undo level history ${historyId}`, removed.error);
      return ERROR;
    }
    return SAVED;
  });
}

/**
 * Cancels a scheduled ("Programado") level history entry of the athlete (S11). The
 * database function runs with the admin's session (it checks the admin, refuses past
 * and current entries, deletes the entry and writes the audit row with her as actor).
 */
export function cancelScheduledLevelChange(
  athleteId: string,
  entryId: string,
  clients: AthleteClients,
): Promise<Result> {
  return guarded("cancel scheduled level change", clients, athleteId, async () => {
    if (!UUID.test(entryId)) return NOT_FOUND;
    const { data, error } = await untyped(clients.admin)
      .from("enrollment_level_history")
      .select("id, effective_from, enrollments!inner(athlete_id)")
      .eq("id", entryId)
      .eq("enrollments.athlete_id", athleteId)
      .maybeSingle();
    if (error) throw error;
    const entry = data as { id: string; effective_from: string } | null;
    if (!entry) return NOT_FOUND;
    if (!isScheduled({ effectiveFrom: entry.effective_from }, bogotaToday())) return CONFLICT;

    const cancelled = await untyped(clients.session).rpc("cancel_scheduled_level_change", {
      p_entry_id: entryId,
    });
    if (cancelled.error) {
      switch (cancelled.error.code) {
        case "42501":
          return FORBIDDEN;
        case "P0002":
          return NOT_FOUND;
        case "23514":
          return CONFLICT;
        default:
          logError("cancel scheduled level change", cancelled.error);
          return ERROR;
      }
    }
    return SAVED;
  });
}

/**
 * Puts the athlete in a group from today (ADR-0037 L59) through
 * public.set_athlete_group() with the admin's own session: it checks that the group is
 * of one of her enrollments, ends the previous one and is audited by trigger.
 */
export function setAthleteGroup(athleteId: string, values: unknown, clients: AthleteClients): Promise<Result> {
  return guarded("set group", clients, athleteId, async () => {
    const parsed = parseGroupForm(values);
    if (!parsed.success) return { status: "invalid", fieldErrors: profileFieldErrors(parsed.error) };
    const { error } = await clients.session.rpc("set_athlete_group", {
      p_athlete_id: athleteId,
      p_group_id: parsed.data.groupId,
    });
    if (!error) return SAVED;
    if (error.code === "42501") return FORBIDDEN;
    // Deleted meanwhile, or of another level: either way she cannot be in it.
    if (error.code === "P0002" || error.code === "23514") {
      return { status: "invalid", fieldErrors: { groupId: ATHLETE_MESSAGES.groupMismatch } };
    }
    logError("set group", error);
    return ERROR;
  });
}

async function changeStatus(
  clients: AthleteClients,
  { actorId, target }: Allowed,
  next: { status: AthleteStatus } & ({ reasonKind: null; reason: null } | StatusReasonInput),
  action: string,
): Promise<Result> {
  const updated = await updateProfile(
    clients.admin,
    target,
    { status: next.status, status_reason_kind: next.reasonKind, status_reason: next.reason },
    target.status,
  );
  if (updated === "failed") return ERROR;
  if (updated === "missed") return CONFLICT;

  const details: Record<string, Json> =
    next.status === "active"
      ? {
          previous_status: target.status,
          previous_reason_kind: target.status_reason_kind,
          previous_reason: target.status_reason,
        }
      : { previous_status: target.status, reason_kind: next.reasonKind, reason: next.reason };
  if (!(await audit(clients.admin, actorId, action, target.id, details))) {
    await updateProfile(
      clients.admin,
      target,
      {
        status: target.status,
        status_reason_kind: target.status_reason_kind,
        status_reason: target.status_reason,
      },
      next.status,
    );
    return ERROR;
  }
  return SAVED;
}

/** "Pasar a Inactiva": active -> inactive with a listed reason (S10, ADR-0036). */
export function inactivateAthlete(
  athleteId: string,
  values: unknown,
  clients: AthleteClients,
): Promise<Result> {
  return guarded("inactivate", clients, athleteId, async (allowed) => {
    const parsed = parseInactivateForm(values);
    if (!parsed.success) return { status: "invalid", fieldErrors: profileFieldErrors(parsed.error) };
    if (allowed.target.status !== "active") return CONFLICT;
    return changeStatus(clients, allowed, { status: "inactive", ...parsed.data }, "athlete.inactivated");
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
    const result = await changeStatus(clients, allowed, { status: "retired", ...parsed.data }, "athlete.retired");
    if (result.status === "saved") await deleteFilesOf(clients.admin, athleteId);
    return result;
  });
}

/** "Reactivar": inactive | retired -> active; the reason is cleared (ADR-0036). */
export function reactivateAthlete(athleteId: string, clients: AthleteClients): Promise<Result> {
  return guarded("reactivate", clients, athleteId, async (allowed) => {
    if (allowed.target.status === "active") return CONFLICT;
    return changeStatus(
      clients,
      allowed,
      { status: "active", reasonKind: null, reason: null },
      "athlete.reactivated",
    );
  });
}
