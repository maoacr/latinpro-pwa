"use server";

import { isAuthRetryableFetchError } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { RedirectType, redirect } from "next/navigation";
import { z } from "zod";

import { saveSection } from "@/lib/accounts/edit-account";
import { pendingOnboardingPath } from "@/lib/auth/access";
import { clientIpFrom } from "@/lib/auth/client-ip";
import { LOGIN_PATH, SESSION_EXPIRED_PATH, homeForRole } from "@/lib/auth/roles";
import { getSenderEnv } from "@/lib/env";
import type { AcceptAnswer } from "@/lib/guardians/change";
import { acceptChange, postponeChange } from "@/lib/guardians/data";
import { loadImageStatus } from "@/lib/image-use/data";
import { type SaveImageResult, postponeImageQuestion, saveImageAnswer } from "@/lib/image-use/save";
import { type Acceptance, acceptTerms } from "@/lib/onboarding/consent";
import type { Seen } from "@/lib/onboarding/contact-data";
import { ONBOARDING_DATA_PATH, ONBOARDING_NOTICES_PATH } from "@/lib/onboarding/paths";
import { completeData, loadSeen } from "@/lib/onboarding/personal-data";
import {
  type CompleteResult,
  type ConsentResult,
  type StepResult,
  isDataStep,
  parseConsent,
  parseConsentSeen,
} from "@/lib/onboarding/schema";
import { type OnboardingState, fetchOnboardingState } from "@/lib/onboarding/state";
import { choosePlan } from "@/lib/plans/data";
import { type PlanResult, parsePlanChoice } from "@/lib/plans/plan-choice";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

/*
 * Server actions of the first-login onboarding (S9; ADR-0021, ADR-0022). They act as
 * the signed-in user (RLS), validate on the server and never log personal data: only
 * the step and the database error code.
 *
 * A form can be sent again from a screen that is already behind: the back button of the phone,
 * another tab, or an answer lost with the connection. So each action first looks at what is done,
 * and a step that is finished writes nothing and opens the one she is in (L101).
 */

type Session = {
  supabase: Awaited<ReturnType<typeof createClient>>;
  userId: string;
  role: "admin" | "coach" | "athlete";
  isMinor: boolean;
};

/** Opens another screen instead of answering the form; `why` is for the log, without personal data. */
type GoTo = { goTo: string; why?: string };

async function currentSession(): Promise<Session | GoTo> {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (!user) {
    // Auth did not answer, which says nothing about her session: she can send the form again.
    if (isAuthRetryableFetchError(authError)) throw new Error("auth: unreachable");
    return { goTo: SESSION_EXPIRED_PATH, why: `no session (${authError?.code ?? authError?.name ?? "none"})` };
  }
  const { data, error } = await supabase
    .from("profiles")
    .select("role, status, is_minor")
    .eq("id", user.id)
    .maybeSingle();
  if (error) throw new Error(`profiles: ${error.code}`);
  if (!data || data.status !== "active") return { goTo: LOGIN_PATH, why: "the account is not active" };
  return { supabase, userId: user.id, role: data.role, isMinor: data.is_minor };
}

/**
 * Runs one step. The next screen takes the place of this one in the history, so going back never
 * shows a step that is already finished.
 */
async function step<Result>(
  name: string,
  run: (session: Session) => Promise<Result | GoTo>,
): Promise<Result | { status: "error" }> {
  let outcome: Result | GoTo;
  try {
    const session = await currentSession();
    outcome = "goTo" in session ? session : await run(session);
  } catch (error) {
    // Messages built by the onboarding modules carry only table names and error codes.
    console.error(`${name}: ${error instanceof Error ? error.message : "unknown error"}`);
    return { status: "error" };
  }
  if (typeof outcome === "object" && outcome !== null && "goTo" in outcome) {
    if (outcome.why) console.warn(`${name}: ${outcome.why}`);
    redirect(outcome.goTo, RedirectType.replace);
  }
  return outcome as Result;
}

/** A step that only the athlete has. Another account can be signed in since: same phone, another tab. */
function athleteStep<Result>(name: string, run: (session: Session) => Promise<Result | GoTo>) {
  return step<Result>(name, async (session) =>
    session.role === "athlete"
      ? run(session)
      : { ...currentStep(session, await stateOf(session)), why: `signed in as ${session.role}` },
  );
}

const stateOf = ({ supabase, userId }: Session) => fetchOnboardingState(supabase, userId);

/** The step she is in now, or her home when she finished. */
const currentStep = ({ role }: Session, state: OnboardingState): GoTo => ({
  goTo: pendingOnboardingPath({ role, ...state }) ?? homeForRole(role),
});

/** After her last step the athlete is offered the notices of the phone, where they can be sent. */
function nextStep(session: Session, state: OnboardingState): GoTo {
  const next = currentStep(session, state);
  return next.goTo === homeForRole(session.role) && getSenderEnv() ? { goTo: ONBOARDING_NOTICES_PATH } : next;
}

/** What was accepted and the evidence of ADR-0021, or why it is not complete. */
async function readAcceptance(
  values: unknown,
  shown: unknown,
): Promise<Acceptance | Extract<ConsentResult, { status: "invalid" | "error" }>> {
  const seen = parseConsentSeen(shown);
  if (!seen) return { status: "error" };
  const parsed = parseConsent(values, seen.isMinor);
  if (!parsed.success) return { status: "invalid", fieldErrors: parsed.fieldErrors };
  const requestHeaders = await headers();
  return {
    seen,
    ip: clientIpFrom(requestHeaders),
    userAgent: requestHeaders.get("user-agent"),
    consent: parsed.data,
  };
}

/** "Aceptar y continuar": records the acceptance of the terms and the data policy on the screen. */
export async function acceptConsentsAction(values: unknown, shown: unknown): Promise<ConsentResult> {
  return step<ConsentResult>("acceptConsents", async (session) => {
    const read = await readAcceptance(values, shown);
    if ("status" in read) return read;
    if ((await acceptTerms(session.supabase, read)) === "changed") return { status: "changed" };
    return currentStep(session, await stateOf(session));
  });
}

type GuardianChangeResult = ConsentResult | { status: Exclude<AcceptAnswer, "accepted"> };

const isId = (value: unknown): value is string => z.uuid().safeParse(value).success;

/**
 * "Aceptar y continuar" of the new main guardian (L102). She is past her first login, so the screens
 * that she visited before have the guardians of then.
 */
export async function acceptGuardianChangeAction(
  changeId: unknown,
  values: unknown,
  shown: unknown,
): Promise<GuardianChangeResult> {
  return athleteStep<GuardianChangeResult>("acceptGuardianChange", async (session) => {
    const read = await readAcceptance(values, shown);
    if ("status" in read) return read;
    if (!isId(changeId) || !read.seen.isMinor) return { status: "error" };
    const answer = await acceptChange(session.supabase, changeId, read);
    if (answer !== "accepted") return { status: answer };
    revalidatePath("/", "layout");
    return currentStep(session, await stateOf(session));
  });
}

/** "Hacerlo después": nothing changes, and the change waits in "Inicio" and in "Mi cuenta". */
export async function postponeGuardianChangeAction(changeId: unknown): Promise<{ status: "error" }> {
  return athleteStep<{ status: "error" }>("postponeGuardianChange", async (session) => {
    if (!isId(changeId)) return { status: "error" };
    await postponeChange(session.supabase, changeId);
    return currentStep(session, await stateOf(session));
  });
}

type ImageAnswerResult = Extract<SaveImageResult, { status: "invalid" }> | { status: "error" };

/** "Guardar respuesta" about her photos and videos (ADR-0040): a yes or a no, both go on. */
export async function answerImageUseAction(values: unknown): Promise<ImageAnswerResult> {
  return athleteStep<ImageAnswerResult>("answerImageUse", async (session) => {
    const { supabase, userId } = session;
    const current = await loadImageStatus(supabase, userId);
    // Once there is an answer, it changes only in "Documentos".
    if (current?.answer === "none") {
      const requestHeaders = await headers();
      const result = await saveImageAnswer({ session: supabase, admin: createAdminClient() }, {
        userId,
        ip: clientIpFrom(requestHeaders),
        userAgent: requestHeaders.get("user-agent"),
        values,
      });
      if (result.status === "invalid") return result;
    }
    return currentStep(session, await stateOf(session));
  });
}

/** "Responder después": goes on without an answer, which is a no meanwhile and waits in "Documentos". */
export async function postponeImageUseAction(): Promise<{ status: "error" }> {
  return athleteStep<{ status: "error" }>("postponeImageUse", async (session) => {
    await postponeImageQuestion(session.supabase);
    return currentStep(session, await stateOf(session));
  });
}

/** "Continuar" / "Siguiente": saves one step of the personal data form, if it is still as it was shown. */
export async function saveDataStepAction(dataStep: unknown, values: unknown, seen: Seen): Promise<StepResult> {
  if (!isDataStep(dataStep)) return { status: "error" };
  return athleteStep<StepResult>(`saveDataStep ${dataStep}`, async (session) => {
    const state = await stateOf(session);
    // What she finished is changed in "Mi cuenta", not with an old copy of this form.
    if (state.personalDataDone || !state.consentsOk) return nextStep(session, state);
    // The academy corrected her mark of minor meanwhile: her steps are others.
    if (dataStep === "acudiente" && !session.isMinor) return { goTo: ONBOARDING_DATA_PATH };

    const { supabase, userId } = session;
    const result = await saveSection(supabase, userId, dataStep, values, seen ?? null);
    if (result.status === "saved") return { status: "saved", seen: await loadSeen(supabase, userId, dataStep) };
    // Of an admin, and of after the first login.
    return result.status === "filling-in" || result.status === "guardian-change" ? { status: "error" } : result;
  });
}

/**
 * "Elige tu plan" · "Continuar" (S2, ADR-0013): saves the athlete's first plan through
 * choose_plan() (current month when chosen on days 1..payment_due_end_day, else next
 * month) and goes on.
 */
export async function choosePlanAction(values: unknown): Promise<PlanResult> {
  return athleteStep<PlanResult>("choosePlan", async (session) => {
    const state = await stateOf(session);
    // She already has one, and another change would be for the next month: that is "Mi plan".
    if (!state.planPending) return nextStep(session, state);
    const parsed = parsePlanChoice(values);
    if (!parsed.success) return { status: "invalid" };
    const result = await choosePlan(session.supabase, parsed.data);
    return result.status === "saved" ? nextStep(session, await stateOf(session)) : result;
  });
}

/** "Confirmar datos": completes the personal data and goes on. */
export async function completeDataAction(): Promise<CompleteResult> {
  return athleteStep<CompleteResult>("completeData", async (session) => {
    const outcome = await completeData(session.supabase, session.userId);
    return outcome === "incomplete" ? { status: "incomplete" } : nextStep(session, await stateOf(session));
  });
}
