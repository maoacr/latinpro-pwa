"use server";

import { revalidatePath } from "next/cache";

import { type SaveGroupResult, deleteGroup, saveGroup } from "@/lib/groups/groups";
import {
  type DeleteGroupResult,
  GROUPS_PATH,
  GROUP_MESSAGES,
  type GroupFormValues,
  type SaveGroupActionResult,
  groupFieldErrors,
  levelInUseMessage,
  outsideHoursErrors,
  parseGroupForm,
} from "@/lib/groups/schema";
import { type Confirmation, confirmationSchema } from "@/lib/hours/hours";
import { createClient } from "@/lib/supabase/server";

/*
 * Server actions of the admin group screens. The caller is checked inside each operation
 * (active admin) and again by the database (RLS and `save_group`), so calling an action
 * directly is safe too.
 */

async function client(context: string) {
  try {
    return await createClient();
  } catch (error) {
    console.error(`${context}: Supabase is not configured: ${String(error)}`);
    return null;
  }
}

const ACTION_RESULT: Record<Exclude<SaveGroupResult["status"], "outside-hours" | "level-in-use" | "confirm">, SaveGroupActionResult> = {
  saved: { status: "saved" },
  "discipline-inactive": {
    status: "invalid",
    fieldErrors: { disciplineId: GROUP_MESSAGES.disciplineInactive },
  },
  "coach-inactive": { status: "invalid", fieldErrors: { coachId: GROUP_MESSAGES.coachInactive } },
  "not-found": { status: "error", message: GROUP_MESSAGES.notFound },
  forbidden: { status: "error", message: "No tienes permiso para guardar grupos." },
  error: { status: "error" },
};

/** "Nuevo grupo" and "Editar grupo". `id` is null when creating one. */
export async function saveGroupAction(
  id: string | null,
  values: GroupFormValues,
  confirmation: Confirmation | null = null,
): Promise<SaveGroupActionResult> {
  const parsed = parseGroupForm(values);
  if (!parsed.success) return { status: "invalid", fieldErrors: groupFieldErrors(parsed.error) };

  const confirmed = confirmationSchema.safeParse(confirmation);
  const supabase = await client("saveGroup");
  if (!supabase || !confirmed.success) return { status: "error" };
  const result = await saveGroup(supabase, { id, input: parsed.data, confirmation: confirmed.data });
  if (result.status === "confirm") return result;
  if (result.status === "outside-hours") {
    return { status: "invalid", fieldErrors: outsideHoursErrors(values.slots, result.weekdays) };
  }
  if (result.status === "level-in-use") return { status: "error", message: levelInUseMessage(result.levels) };
  // A group that moves can cancel personalized classes of the other areas.
  if (result.status === "saved") revalidatePath("/", "layout");
  return ACTION_RESULT[result.status];
}

/** "¿Borrar el grupo…?" */
export async function deleteGroupAction(id: string): Promise<DeleteGroupResult> {
  const supabase = await client("deleteGroup");
  if (!supabase) return { status: "error" };
  const result = await deleteGroup(supabase, id);
  if (result.status === "deleted") revalidatePath(GROUPS_PATH);
  return result;
}
