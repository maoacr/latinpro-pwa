import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import type { AccountClients } from "@/lib/accounts/provision-account";
import { UUID } from "@/lib/athletes/schema";
import { deleteFilesOf } from "@/lib/documents/store";
import { toChangeResult } from "@/lib/hours/data";
import type { ChangeResult, Confirmation } from "@/lib/hours/hours";
import { deleteProfilePhotos } from "@/lib/photos/store";
import type { Database } from "@/lib/supabase/database.types";

import type { DeleteCoachResult, DeletionBlock, RetireCoachInput } from "./leave";

/*
 * "Dar de baja", "Reactivar" and "Eliminar" of a coach (L80) with the admin's own session.
 * Each one is a single database function: it checks the active admin, changes everything or
 * nothing, and audits it with her as the author.
 */

type Client = SupabaseClient<Database>;

const NOT_FOUND = "No encontramos este entrenador.";

const MESSAGES: Record<string, string> = {
  forbidden: "No tienes permiso para cambiar entrenadores.",
  not_found: NOT_FOUND,
  conflict: "El entrenador cambió mientras tanto. Recarga la página e inténtalo de nuevo.",
  groups: "Sus grupos o los entrenadores cambiaron mientras tanto. Recarga la página y elige de nuevo.",
};

export async function retireCoach(
  session: Client,
  coachId: string,
  { reasonKind, reason, groups }: RetireCoachInput,
  confirmation: Confirmation | null,
): Promise<ChangeResult> {
  if (!UUID.test(coachId)) return { status: "error", message: NOT_FOUND };
  const answer = await session.rpc("retire_coach", {
    p_coach_id: coachId,
    p_reason_kind: reasonKind,
    p_reason: reason ?? undefined,
    p_groups: groups.map(({ groupId, coachId: to }) => ({ group_id: groupId, coach_id: to })),
    p_confirmed: confirmation?.classIds,
  });
  return toChangeResult("retire_coach", answer, MESSAGES);
}

export async function reactivateCoach(session: Client, coachId: string): Promise<ChangeResult> {
  if (!UUID.test(coachId)) return { status: "error", message: NOT_FOUND };
  return toChangeResult("reactivate_coach", await session.rpc("reactivate_coach", { p_coach_id: coachId }), MESSAGES);
}

const blockSchema = z.enum(["history", "groups"]).nullable();

/** Why the coach cannot be deleted, or null when she can. */
export async function coachDeletionBlock(session: Client, coachId: string): Promise<DeletionBlock | null> {
  const { data, error } = await session.rpc("coach_deletion_block", { p_coach_id: coachId });
  if (error) throw new Error(`coach_deletion_block: ${error.code}`);
  return blockSchema.parse(data);
}

const deletedSchema = z.object({ status: z.enum(["deleted", "not_found", "history", "groups"]) });

/** Deletes the account and, once it is gone, the files of her photo and of her documents. */
export async function deleteCoach(coachId: string, { session, admin }: AccountClients): Promise<DeleteCoachResult> {
  if (!UUID.test(coachId)) return { status: "not-found" };
  const { data, error } = await session.rpc("delete_coach", { p_coach_id: coachId });
  if (error) {
    if (error.code === "42501") return { status: "forbidden" };
    console.error(`delete_coach: ${error.code}`);
    return { status: "error" };
  }
  const { status } = deletedSchema.parse(data);
  if (status === "not_found") return { status: "not-found" };
  if (status === "deleted") {
    await deleteProfilePhotos(admin, coachId);
    await deleteFilesOf(admin, coachId);
  }
  return { status };
}
