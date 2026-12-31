"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";

import { pendingOnboardingPath } from "@/lib/auth/access";
import { clientIpFrom } from "@/lib/auth/client-ip";
import { homeForRole } from "@/lib/auth/roles";
import { getSenderEnv } from "@/lib/env";
import { type SaveImageResult, saveImageAnswer } from "@/lib/image-use/data";
import { IMAGE_LATER_COOKIE, IMAGE_LATER_OPTIONS } from "@/lib/image-use/later";
import { currentConsentDocuments, recordConsents } from "@/lib/onboarding/consent";
import { ONBOARDING_NOTICES_PATH } from "@/lib/onboarding/paths";
import { completeData, saveStep } from "@/lib/onboarding/personal-data";
import {
  type CompleteResult,
  type ConsentResult,
  type StepResult,
  isDataStep,
  parseConsent,
  parseStep,
} from "@/lib/onboarding/schema";
import { fetchOnboardingState } from "@/lib/onboarding/state";
import { choosePlan } from "@/lib/plans/data";
import { type PlanResult, parsePlanChoice } from "@/lib/plans/plan-choice";
import { createClient } from "@/lib/supabase/server";

/*
 * Server actions of the first-login onboarding (S9; ADR-0021, ADR-0022). They act as
 * the signed-in user (RLS), validate on the server and never log personal data: only
 * the step and the database error code.
 */

type Session = {
  supabase: Awaited<ReturnType<typeof createClient>>;
  userId: string;
  role: "admin" | "coach" | "athlete";
  isMinor: boolean;
};

async function currentSession(): Promise<Session | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const { data, error } = await supabase
    .from("profiles")
    .select("role, status, is_minor")
    .eq("id", user.id)
    .maybeSingle();
  if (error) throw new Error(`profiles: ${error.code}`);
  if (!data || data.status !== "active") return null;
  return { supabase, userId: user.id, role: data.role, isMinor: data.is_minor };
}

function logError(action: string, error: unknown) {
  // Messages built by the onboarding modules carry only table names and error codes.
  console.error(`${action}: ${error instanceof Error ? error.message : "unknown error"}`);
}

/** Where the user goes once this onboarding piece is done. */
async function nextPath(session: Session): Promise<string> {
  const postponedBy = (await cookies()).get(IMAGE_LATER_COOKIE)?.value;
  const state = await fetchOnboardingState(session.supabase, session.userId, postponedBy);
  return pendingOnboardingPath({ role: session.role, ...state }) ?? homeForRole(session.role);
}

/** After her last step the athlete is offered the notices of the phone, where they can be sent. */
async function nextAthletePath(session: Session): Promise<string> {
  const path = await nextPath(session);
  return path === homeForRole(session.role) && getSenderEnv() ? ONBOARDING_NOTICES_PATH : path;
}

/** "Aceptar y continuar": records the acceptance of the current terms and data policy. */
export async function acceptConsentsAction(values: unknown): Promise<ConsentResult> {
  let destination: string;
  try {
    const session = await currentSession();
    if (!session) return { status: "error" };

    const parsed = parseConsent(values, session.isMinor);
    if (!parsed.success) return { status: "invalid", fieldErrors: parsed.fieldErrors };

    const documents = await currentConsentDocuments(session.supabase);
    const requestHeaders = await headers();
    await recordConsents(session.supabase, {
      userId: session.userId,
      documentIds: documents.map((document) => document.id),
      ip: clientIpFrom(requestHeaders),
      userAgent: requestHeaders.get("user-agent"),
      consent: parsed.data,
    });
    destination = await nextPath(session);
  } catch (error) {
    logError("acceptConsents", error);
    return { status: "error" };
  }
  redirect(destination);
}

type ImageAnswerResult = Extract<SaveImageResult, { status: "invalid" }> | { status: "error" };

/** "Guardar respuesta" about her photos and videos (ADR-0040): a yes or a no, both go on. */
export async function answerImageUseAction(values: unknown): Promise<ImageAnswerResult> {
  let destination: string;
  try {
    const session = await currentSession();
    if (!session || session.role !== "athlete") return { status: "error" };
    const requestHeaders = await headers();
    const result = await saveImageAnswer(session.supabase, {
      userId: session.userId,
      ip: clientIpFrom(requestHeaders),
      userAgent: requestHeaders.get("user-agent"),
      values,
    });
    if (result.status === "invalid") return result;
    destination = await nextPath(session);
  } catch (error) {
    logError("answerImageUse", error);
    return { status: "error" };
  }
  redirect(destination);
}

/** "Responder después": goes on without an answer, which is a no meanwhile. */
export async function postponeImageUseAction(): Promise<{ status: "error" }> {
  let destination: string;
  try {
    const session = await currentSession();
    if (!session || session.role !== "athlete") return { status: "error" };
    (await cookies()).set(IMAGE_LATER_COOKIE, session.userId, IMAGE_LATER_OPTIONS);
    destination = await nextPath(session);
  } catch (error) {
    logError("postponeImageUse", error);
    return { status: "error" };
  }
  redirect(destination);
}

/** "Continuar" / "Siguiente": saves one step of the personal data form. */
export async function saveDataStepAction(step: unknown, values: unknown): Promise<StepResult> {
  if (!isDataStep(step)) return { status: "error" };
  try {
    const session = await currentSession();
    if (!session || session.role !== "athlete") return { status: "error" };
    if (step === "acudiente" && !session.isMinor) return { status: "error" };

    const parsed = parseStep(step, values);
    if (!parsed.success) return { status: "invalid", fieldErrors: parsed.fieldErrors };

    await saveStep(session.supabase, session.userId, step, parsed.data);
    return { status: "saved" };
  } catch (error) {
    logError(`saveDataStep ${step}`, error);
    return { status: "error" };
  }
}

/**
 * "Elige tu plan" · "Continuar" (S2, ADR-0013): saves the athlete's first plan through
 * choose_plan() (current month when chosen on days 1..payment_due_end_day, else next
 * month) and goes on.
 */
export async function choosePlanAction(values: unknown): Promise<PlanResult> {
  let destination: string;
  try {
    const session = await currentSession();
    if (!session || session.role !== "athlete") return { status: "error" };
    const parsed = parsePlanChoice(values);
    if (!parsed.success) return { status: "invalid" };
    const result = await choosePlan(session.supabase, parsed.data);
    if (result.status !== "saved") return result;
    destination = await nextAthletePath(session);
  } catch (error) {
    logError("choosePlan", error);
    return { status: "error" };
  }
  redirect(destination);
}

/** "Confirmar datos": completes the personal data and goes to the role home. */
export async function completeDataAction(): Promise<CompleteResult> {
  let destination: string;
  try {
    const session = await currentSession();
    if (!session || session.role !== "athlete") return { status: "error" };
    const outcome = await completeData(session.supabase, session.userId);
    if (outcome === "incomplete") return { status: "incomplete" };
    destination = await nextAthletePath(session);
  } catch (error) {
    logError("completeData", error);
    return { status: "error" };
  }
  redirect(destination);
}
