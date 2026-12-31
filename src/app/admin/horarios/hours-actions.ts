"use server";

import { revalidatePath } from "next/cache";

import { UUID } from "@/lib/athletes/schema";
import { bogotaDate } from "@/lib/attendance/dates";
import {
  cancelGroupClass,
  deleteException,
  saveException,
  saveWeeklyHours,
  scheduleMakeup,
} from "@/lib/hours/data";
import {
  type CancelGroupClassValues,
  type ChangeResult,
  type CoachWeekSource,
  type Confirmation,
  type ExceptionValues,
  type HourValues,
  type MakeupValues,
  type Owner,
  cancelGroupClassSchema,
  confirmationSchema,
  exceptionSchema,
  makeupSchema,
  parseWeek,
} from "@/lib/hours/hours";
import { createClient } from "@/lib/supabase/server";

/*
 * Server actions of the hours of the academy and of the coaches, the closures and the
 * make-ups (ADR-0038). The database functions check the active admin, so calling an action
 * directly is safe too. They can change the classes of every role, so everything private
 * is read again.
 */

type Client = Awaited<ReturnType<typeof createClient>>;

const ERROR: ChangeResult = { status: "error" };

const validOwner = (owner: Owner) => owner === null || UUID.test(owner);

async function change(
  context: string,
  confirmation: Confirmation | null,
  run: (client: Client, confirmation: Confirmation | null) => Promise<ChangeResult>,
): Promise<ChangeResult> {
  const confirmed = confirmationSchema.safeParse(confirmation);
  if (!confirmed.success) return ERROR;
  try {
    const result = await run(await createClient(), confirmed.data);
    if (result.status === "saved") revalidatePath("/", "layout");
    return result;
  } catch (error) {
    console.error(`${context}: ${error instanceof Error ? error.message : String(error)}`);
    return ERROR;
  }
}

/** Usual week of the academy (null) or of a coach. */
export async function saveWeeklyHoursAction(
  owner: Owner,
  values: HourValues[],
  confirmation: Confirmation | null,
): Promise<ChangeResult> {
  const parsed = parseWeek(values);
  // Without hours it would mean something else for a coach: saveCoachSourceAction() says it.
  if (!validOwner(owner) || !parsed.success || parsed.data.length === 0) return ERROR;
  return change("saveWeeklyHours", confirmation, (client, confirmed) =>
    saveWeeklyHours(client, owner, parsed.data, confirmed),
  );
}

/** A coach without hours of her own: she follows the academy, or takes no personalized classes (L81). */
export async function saveCoachSourceAction(
  coachId: string,
  source: Exclude<CoachWeekSource, "own">,
  confirmation: Confirmation | null,
): Promise<ChangeResult> {
  if (!UUID.test(coachId) || !["academy", "none"].includes(source)) return ERROR;
  return change("saveCoachSource", confirmation, (client, confirmed) =>
    saveWeeklyHours(client, coachId, source === "academy" ? null : [], confirmed),
  );
}

/** A closure or some extra hours. */
export async function saveExceptionAction(
  owner: Owner,
  values: ExceptionValues,
  confirmation: Confirmation | null,
): Promise<ChangeResult> {
  const parsed = exceptionSchema(owner, bogotaDate(new Date())).safeParse(values);
  if (!validOwner(owner) || !parsed.success) return ERROR;
  return change("saveException", confirmation, (client, confirmed) =>
    saveException(client, owner, parsed.data, confirmed),
  );
}

export async function deleteExceptionAction(id: string, confirmation: Confirmation | null): Promise<ChangeResult> {
  if (!UUID.test(id)) return ERROR;
  return change("deleteException", confirmation, (client, confirmed) => deleteException(client, id, confirmed));
}

export async function scheduleMakeupAction(
  id: string,
  values: MakeupValues,
  confirmation: Confirmation | null,
): Promise<ChangeResult> {
  const parsed = makeupSchema.safeParse(values);
  if (!UUID.test(id) || !parsed.success) return ERROR;
  return change("scheduleMakeup", confirmation, (client, confirmed) =>
    scheduleMakeup(client, id, parsed.data, confirmed),
  );
}

/** One coming class of a group. */
export async function cancelGroupClassAction(groupId: string, values: CancelGroupClassValues): Promise<ChangeResult> {
  const parsed = cancelGroupClassSchema.safeParse(values);
  if (!UUID.test(groupId) || !parsed.success) return ERROR;
  return change("cancelGroupClass", null, (client) => cancelGroupClass(client, groupId, parsed.data));
}
