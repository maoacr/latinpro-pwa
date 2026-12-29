"use server";

import { cancelPlanChange, choosePlan, loadMyPlan } from "@/lib/plans/data";
import { type PlanResult, parsePlanChoice, planChangeStep } from "@/lib/plans/plan-choice";
import { athleteSession } from "@/lib/plans/session";

/*
 * "Mi plan" actions (S2; ADR-0013, ADR-0036: the change is direct, no request). They act
 * as the signed-in athlete (RLS + SECURITY DEFINER functions) and log only codes.
 */

function logError(action: string, error: unknown) {
  console.error(`${action}: ${error instanceof Error ? error.message : "unknown error"}`);
}

/** Change of plan: applies from next month; her current plan again cancels the change. */
export async function changePlanAction(values: unknown): Promise<PlanResult> {
  try {
    const session = await athleteSession({ redirectAway: false });
    if (!session) return { status: "error" };
    const parsed = parsePlanChoice(values);
    if (!parsed.success) return { status: "invalid" };

    const plan = await loadMyPlan(session.supabase, session.userId);
    const step = planChangeStep({ current: plan.current, scheduled: plan.scheduled, choice: parsed.data });
    if (step === "none") return { status: "saved" };
    if (step === "cancel") {
      return (await cancelPlanChange(session.supabase)) === "error" ? { status: "error" } : { status: "saved" };
    }
    return await choosePlan(session.supabase, parsed.data);
  } catch (error) {
    logError("changePlan", error);
    return { status: "error" };
  }
}

/** "Cancelar cambio": keeps the plan in force next month. */
export async function cancelPlanChangeAction(): Promise<{ status: "saved" | "error" }> {
  try {
    const session = await athleteSession({ redirectAway: false });
    if (!session) return { status: "error" };
    return (await cancelPlanChange(session.supabase)) === "error" ? { status: "error" } : { status: "saved" };
  } catch (error) {
    logError("cancelPlanChange", error);
    return { status: "error" };
  }
}
