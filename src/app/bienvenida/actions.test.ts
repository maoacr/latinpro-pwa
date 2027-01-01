import { AuthApiError, AuthRetryableFetchError } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { OTHER_GUARDIAN } from "@/lib/onboarding/schema";

vi.mock("server-only", () => ({}));

const redirect = vi.hoisted(() =>
  vi.fn((path: string, type: string) => {
    throw new Error(`redirect ${type} ${path}`);
  }),
);
const session = vi.hoisted(() => ({
  user: { id: "u1" } as { id: string } | null,
  error: null as unknown,
  profile: { role: "athlete", status: "active", is_minor: true } as Record<string, unknown> | null,
}));
const state = vi.hoisted(() => ({ guardianChange: null as "ask" | "later" | null, consentsOk: true, imagePending: false, personalDataDone: false, planPending: false }));
const calls = vi.hoisted(() => ({
  acceptTerms: vi.fn(),
  acceptChange: vi.fn(),
  postponeChange: vi.fn(),
  revalidate: vi.fn(),
  saveSection: vi.fn(),
  saveImageAnswer: vi.fn(),
  choosePlan: vi.fn(),
  completeData: vi.fn(),
  image: vi.fn(),
}));

vi.mock("next/navigation", () => ({ redirect, RedirectType: { push: "push", replace: "replace" } }));
vi.mock("next/cache", () => ({ revalidatePath: calls.revalidate }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("@/lib/env", () => ({ getSenderEnv: () => ({}) }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({}) }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => {
    const query = { select: () => query, eq: () => query, maybeSingle: async () => ({ data: session.profile, error: null }) };
    return { auth: { getUser: async () => ({ data: { user: session.user }, error: session.error }) }, from: () => query };
  },
}));
vi.mock("@/lib/onboarding/state", () => ({ fetchOnboardingState: async () => state }));
vi.mock("@/lib/onboarding/consent", () => ({ acceptTerms: calls.acceptTerms }));
vi.mock("@/lib/guardians/data", () => ({ acceptChange: calls.acceptChange, postponeChange: calls.postponeChange }));
vi.mock("@/lib/onboarding/personal-data", () => ({ completeData: calls.completeData, loadSeen: async () => "now" }));
vi.mock("@/lib/accounts/edit-account", () => ({ saveSection: calls.saveSection }));
vi.mock("@/lib/image-use/data", () => ({ loadImageStatus: calls.image }));
vi.mock("@/lib/image-use/save", () => ({ saveImageAnswer: calls.saveImageAnswer, postponeImageQuestion: async () => {} }));
vi.mock("@/lib/plans/data", () => ({ choosePlan: calls.choosePlan }));

import {
  acceptConsentsAction,
  acceptGuardianChangeAction,
  answerImageUseAction,
  choosePlanAction,
  completeDataAction,
  postponeGuardianChangeAction,
  postponeImageUseAction,
  saveDataStepAction,
} from "./actions";

const SEEN = { isMinor: false, documents: [], guardians: [] };
const ACCEPTED = { termsAccepted: true, dataPolicyAccepted: true };
const CHANGE = "22222222-2222-4222-8222-222222222222";
const SEEN_MINOR = { ...SEEN, isMinor: true };
/** The new main guardian writes the document and accepts everything herself. */
const GUARDIAN = {
  ...ACCEPTED,
  guardianId: OTHER_GUARDIAN,
  guardianFirstName: "Carlos",
  guardianSecondName: "",
  guardianFirstSurname: "Ramírez",
  guardianSecondSurname: "",
  guardianDocType: "CC",
  guardianDocNumber: "79456123",
  guardianRelationship: "Padre",
  declarationAccepted: true,
};
const PLAN = { packageId: "11111111-1111-4111-8111-111111111111", personalized: false, quantity: 1 };

/** Every form of the first login, as a screen that was left behind sends it. */
const FORMS: Array<[string, () => Promise<unknown>]> = [
  ["terms", () => acceptConsentsAction(ACCEPTED, SEEN)],
  ["another main guardian", () => acceptGuardianChangeAction(CHANGE, GUARDIAN, SEEN_MINOR)],
  ["another main guardian, later", () => postponeGuardianChangeAction(CHANGE)],
  ["photos", () => answerImageUseAction({})],
  ["photos, later", () => postponeImageUseAction()],
  ["data step", () => saveDataStepAction("acudiente", {}, null)],
  ["data summary", () => completeDataAction()],
  ["plan", () => choosePlanAction(PLAN)],
];

beforeEach(() => {
  vi.clearAllMocks();
  session.user = { id: "u1" };
  session.error = null;
  session.profile = { role: "athlete", status: "active", is_minor: true };
  Object.assign(state, { guardianChange: null, consentsOk: true, imagePending: false, personalDataDone: false, planPending: false });
  calls.acceptTerms.mockResolvedValue("accepted");
  calls.acceptChange.mockResolvedValue("accepted");
  calls.saveSection.mockResolvedValue({ status: "saved" });
  calls.saveImageAnswer.mockResolvedValue({ status: "saved" });
  calls.choosePlan.mockResolvedValue({ status: "saved" });
  calls.completeData.mockResolvedValue("completed");
  calls.image.mockResolvedValue({ answer: "yes", answeredBy: "guardian" });
});

describe("first login: a form that is sent again (L101)", () => {
  it.each(FORMS)("%s: once everything is done, it opens where she goes on and never fails", async (_, send) => {
    state.personalDataDone = true;
    await expect(send()).rejects.toThrow(/^redirect replace \/(deportista|bienvenida\/avisos)$/);
    expect(calls.saveSection).not.toHaveBeenCalled();
    expect(calls.saveImageAnswer).not.toHaveBeenCalled();
    expect(calls.choosePlan).not.toHaveBeenCalled();
  });

  it.each(FORMS)("%s: with the session lost, it takes her to sign in again and logs why", async (_, send) => {
    const log = vi.spyOn(console, "warn").mockImplementation(() => {});
    session.user = null;
    session.error = new AuthApiError("Invalid Refresh Token", 400, "refresh_token_not_found");
    await expect(send()).rejects.toThrow("redirect replace /sesion-expirada");
    expect(log.mock.calls.flat().join()).toMatch(/^\w+( \w+)?: no session \(refresh_token_not_found\)$/);
  });

  it.each(FORMS)("%s: when the sign-in service does not answer, she is not sent out", async (_, send) => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    session.user = null;
    session.error = new AuthRetryableFetchError("fetch failed", 0);
    expect(await send()).toEqual({ status: "error" });
  });

  it.each(FORMS.slice(1))("%s: signed in meanwhile as somebody of the academy, it opens that home", async (_, send) => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    session.profile = { role: "admin", status: "active", is_minor: false };
    Object.assign(state, { personalDataDone: true });
    await expect(send()).rejects.toThrow("redirect replace /admin");
    expect(calls.saveSection).not.toHaveBeenCalled();
    expect(calls.choosePlan).not.toHaveBeenCalled();
  });

  it.each(FORMS)("%s: of an account that is not active any more, it goes to the login", async (_, send) => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    session.profile = { role: "athlete", status: "inactive", is_minor: true };
    await expect(send()).rejects.toThrow("redirect replace /login");
  });

  it("an earlier step opens the one she is in", async () => {
    await expect(acceptConsentsAction(ACCEPTED, SEEN)).rejects.toThrow("redirect replace /bienvenida/datos");
    await expect(answerImageUseAction({})).rejects.toThrow("redirect replace /bienvenida/datos");
  });
});

describe("first login: the steps", () => {
  it("photos: left for later, the yes can still be given", async () => {
    calls.image.mockResolvedValue({ answer: "none", answeredBy: "guardian" });
    await expect(answerImageUseAction({})).rejects.toThrow("redirect replace /bienvenida/datos");
    expect(calls.saveImageAnswer).toHaveBeenCalledTimes(1);
  });

  it("terms: what changed meanwhile is told, and nothing else happens", async () => {
    calls.acceptTerms.mockResolvedValue("changed");
    expect(await acceptConsentsAction(ACCEPTED, SEEN)).toEqual({ status: "changed" });
    expect(await acceptConsentsAction(ACCEPTED, null)).toEqual({ status: "error" });
  });

  it("data: answers with the step as it is saved now, or that it was saved from another screen", async () => {
    expect(await saveDataStepAction("contacto", { a: 1 }, { b: 2 })).toEqual({ status: "saved", seen: "now" });
    expect(calls.saveSection).toHaveBeenCalledWith(expect.anything(), "u1", "contacto", { a: 1 }, { b: 2 });
    calls.saveSection.mockResolvedValue({ status: "changed" });
    expect(await saveDataStepAction("contacto", {}, null)).toEqual({ status: "changed" });
  });

  it("another main guardian: accepts, and every screen she visited is read again (L102)", async () => {
    Object.assign(state, { personalDataDone: true, imagePending: true });
    await expect(acceptGuardianChangeAction(CHANGE, GUARDIAN, SEEN_MINOR)).rejects.toThrow("redirect replace /bienvenida/fotos-y-videos");
    expect(calls.acceptChange).toHaveBeenCalledWith(expect.anything(), CHANGE, {
      seen: SEEN_MINOR,
      ip: null,
      userAgent: null,
      consent: { guardian: expect.objectContaining({ id: null, docNumber: "79456123" }) },
    });
    expect(calls.revalidate).toHaveBeenCalledWith("/", "layout");
  });

  it.each(["changed", "cancelled"] as const)("another main guardian: %s, so nothing was accepted", async (answer) => {
    Object.assign(state, { personalDataDone: true, guardianChange: "ask" });
    calls.acceptChange.mockResolvedValue(answer);
    expect(await acceptGuardianChangeAction(CHANGE, GUARDIAN, SEEN_MINOR)).toEqual({ status: answer });
    expect(calls.revalidate).not.toHaveBeenCalled();
  });

  it.each([
    ["without the declaration", { ...GUARDIAN, declarationAccepted: false }, "declarationAccepted"],
    ["without the document", { ...GUARDIAN, guardianDocNumber: "" }, "guardianDocNumber"],
    ["without the terms", { ...GUARDIAN, termsAccepted: false }, "termsAccepted"],
  ])("another main guardian: %s it never reaches the database", async (_, values, field) => {
    expect(await acceptGuardianChangeAction(CHANGE, values, SEEN_MINOR)).toMatchObject({
      status: "invalid",
      fieldErrors: { [field]: expect.any(String) },
    });
    expect(await acceptGuardianChangeAction("x", GUARDIAN, SEEN_MINOR)).toEqual({ status: "error" });
    expect(await acceptGuardianChangeAction(CHANGE, ACCEPTED, SEEN)).toEqual({ status: "error" });
    expect(calls.acceptChange).not.toHaveBeenCalled();
  });

  it("another main guardian: left for later, she goes on", async () => {
    Object.assign(state, { personalDataDone: true });
    await expect(postponeGuardianChangeAction(CHANGE)).rejects.toThrow(/^redirect replace \/deportista$/);
    expect(calls.postponeChange).toHaveBeenCalledWith(expect.anything(), CHANGE);
    expect(await postponeGuardianChangeAction("x")).toEqual({ status: "error" });
  });

  it("data: an account that is not a minor any more gets its own steps", async () => {
    session.profile = { role: "athlete", status: "active", is_minor: false };
    await expect(saveDataStepAction("acudiente", {}, null)).rejects.toThrow("redirect replace /bienvenida/datos");
  });

  it("data: the last step goes on to the plan, or to the notices of the phone", async () => {
    Object.assign(state, { personalDataDone: true, planPending: true });
    await expect(completeDataAction()).rejects.toThrow("redirect replace /bienvenida/plan");
    await expect(choosePlanAction(PLAN)).rejects.toThrow("redirect replace /bienvenida/plan");
    expect(calls.choosePlan).toHaveBeenCalledTimes(1);
    state.planPending = false;
    await expect(completeDataAction()).rejects.toThrow("redirect replace /bienvenida/avisos");
  });

  it("a failure of the database is an error she can send again, without her data in the log", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    calls.saveSection.mockRejectedValue(new Error("save_athlete_contact: 57014"));
    expect(await saveDataStepAction("contacto", { phone: "3101234567" }, null)).toEqual({ status: "error" });
    expect(log.mock.calls.flat().join()).not.toContain("3101234567");
  });
});
