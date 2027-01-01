import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import { type IdentityFormValues, firstErrors } from "@/lib/accounts/identity-schema";
import {
  type AccountClients,
  callerIsActiveAdmin,
  logAccountError,
  provisionAccount,
} from "@/lib/accounts/provision-account";
import { parseInactivateForm } from "@/lib/athletes/profile-schema";
import { UUID } from "@/lib/athletes/schema";
import { toChangeResult } from "@/lib/hours/data";
import type { ChangeResult } from "@/lib/hours/hours";
import type { Database } from "@/lib/supabase/database.types";

import { type CreateAdminResult, parseAdminForm } from "./schema";

/*
 * What an admin does with the accounts of the others (ADR-0036, L97).
 *
 * - "Nueva cuenta": as a coach (ADR-0006, ADR-0015), with an `admin.created` audit row.
 * - "Dar de baja" and "Reactivar": one database function each, with the session of the admin. It
 *   keeps at least one active admin, also with two people at once, and audits who did it.
 */

type Client = SupabaseClient<Database>;

const LOG_PREFIX = "createAdmin";

export async function createAdmin(values: unknown, { session, admin }: AccountClients): Promise<CreateAdminResult> {
  let actorId: string | null;
  try {
    actorId = await callerIsActiveAdmin(session);
  } catch (error) {
    logAccountError(LOG_PREFIX, "caller", error, "");
    return { status: "error" };
  }
  if (!actorId) return { status: "forbidden" };

  const parsed = parseAdminForm(values);
  if (!parsed.success) {
    return { status: "invalid", fieldErrors: firstErrors<keyof IdentityFormValues>(parsed.error) };
  }
  const result = await provisionAccount(admin, {
    role: "admin",
    isMinor: false,
    identity: parsed.data,
    actorId,
    logPrefix: LOG_PREFIX,
    audit: { action: "admin.created", details: {} },
  });
  return result.status === "created" ? { status: "created", username: result.username } : result;
}

const NOT_FOUND = "No encontramos esta cuenta.";

const MESSAGES: Record<string, string> = {
  forbidden: "No tienes permiso para cambiar las cuentas de admin.",
  not_found: NOT_FOUND,
  conflict: "La cuenta cambió mientras tanto. Recarga la página e inténtalo de nuevo.",
  self: "No puedes darte de baja. Tiene que hacerlo otro admin.",
};

export async function retireAdmin(session: Client, adminId: string, values: unknown): Promise<ChangeResult> {
  if (!UUID.test(adminId)) return { status: "error", message: NOT_FOUND };
  const parsed = parseInactivateForm(values);
  if (!parsed.success) return { status: "error" };
  const answer = await session.rpc("retire_admin", {
    p_admin_id: adminId,
    p_reason_kind: parsed.data.reasonKind,
    p_reason: parsed.data.reason ?? undefined,
  });
  return toChangeResult("retire_admin", answer, MESSAGES);
}

export async function reactivateAdmin(session: Client, adminId: string): Promise<ChangeResult> {
  if (!UUID.test(adminId)) return { status: "error", message: NOT_FOUND };
  return toChangeResult("reactivate_admin", await session.rpc("reactivate_admin", { p_admin_id: adminId }), MESSAGES);
}
