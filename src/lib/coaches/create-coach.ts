import "server-only";

import {
  type AccountClients,
  callerIsActiveAdmin,
  logAccountError,
  provisionAccount,
} from "@/lib/accounts/provision-account";

import { type CreateCoachResult, coachFieldErrors, parseCoachForm } from "./schema";

/*
 * Admin creates a coach (ADR-0006, ADR-0007, ADR-0015): the caller must be an active
 * admin, the input is validated with the schema of the form, and `provisionAccount`
 * creates the account (role coach, always an adult) with a `coach.created` audit row.
 */

const LOG_PREFIX = "createCoach";

export async function createCoach(
  values: unknown,
  { session, admin }: AccountClients,
): Promise<CreateCoachResult> {
  let actorId: string | null;
  try {
    actorId = await callerIsActiveAdmin(session);
  } catch (error) {
    logAccountError(LOG_PREFIX, "caller", error, "");
    return { status: "error" };
  }
  if (!actorId) return { status: "forbidden" };

  const parsed = parseCoachForm(values);
  if (!parsed.success) {
    return { status: "invalid", fieldErrors: coachFieldErrors(parsed.error) };
  }

  return provisionAccount(admin, {
    role: "coach",
    isMinor: false,
    identity: parsed.data,
    actorId,
    logPrefix: LOG_PREFIX,
    audit: { action: "coach.created", details: {} },
  });
}
