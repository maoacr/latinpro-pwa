// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const mocks = vi.hoisted(() => ({
  revalidatePath: vi.fn(),
  anySession: vi.fn(),
  saveSection: vi.fn(),
  saveStaff: vi.fn(),
  saveProfilePhoto: vi.fn(),
  removeProfilePhoto: vi.fn(),
}));
vi.mock("next/cache", () => mocks);
vi.mock("@/lib/auth/role-session", () => mocks);
vi.mock("@/lib/accounts/edit-account", () => mocks);
vi.mock("@/lib/photos/store", () => mocks);
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => "admin" }));

const { removeOwnPhotoAction, saveOwnPhotoAction, saveSectionAction, saveStaffAction } = await import("./actions");

const signIn = (role: string | null) =>
  mocks.anySession.mockResolvedValue(role && { supabase: "own", userId: "me", role });
const log = vi.spyOn(console, "error").mockImplementation(() => {});

beforeEach(() => {
  vi.clearAllMocks();
  for (const save of [mocks.saveSection, mocks.saveStaff, mocks.saveProfilePhoto, mocks.removeProfilePhoto]) {
    save.mockResolvedValue({ status: "saved" });
  }
});

describe("saveSectionAction", () => {
  it("saves a section of the signed-in athlete and refreshes every screen", async () => {
    signIn("athlete");
    expect(await saveSectionAction("salud", { eps: "EPS" }, { eps: null })).toEqual({ status: "saved" });
    expect(mocks.saveSection).toHaveBeenCalledWith("own", "me", "salud", { eps: "EPS" }, { eps: null });
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/", "layout");
  });

  it.each([
    ["a coach", "coach", "salud"],
    ["nobody signed in", null, "salud"],
    ["a section that does not exist", "athlete", "resumen"],
  ])("refuses %s", async (_, role, section) => {
    signIn(role);
    expect(await saveSectionAction(section, {}, null)).toEqual({ status: "error" });
    expect(mocks.saveSection).not.toHaveBeenCalled();
  });

  it("logs what failed without the values", async () => {
    signIn("athlete");
    mocks.saveSection.mockRejectedValue(new Error("health_data: 42501"));
    expect(await saveSectionAction("salud", { allergies: "Penicilina" }, null)).toEqual({ status: "error" });
    expect(log).toHaveBeenCalledWith("saveSection salud: health_data: 42501");
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });
});

describe("saveStaffAction", () => {
  it.each(["coach", "admin"])("saves the data of the signed-in %s", async (role) => {
    signIn(role);
    expect(await saveStaffAction({ phone: "" })).toEqual({ status: "saved" });
    expect(mocks.saveStaff).toHaveBeenCalledWith("own", "me", role, { phone: "" });
  });

  it("refuses an athlete", async () => {
    signIn("athlete");
    expect(await saveStaffAction({})).toEqual({ status: "error" });
    expect(mocks.saveStaff).not.toHaveBeenCalled();
  });
});

describe("own photo", () => {
  it.each(["athlete", "coach", "admin"])("belongs to the signed-in %s", async (role) => {
    signIn(role);
    expect(await saveOwnPhotoAction(new FormData())).toEqual({ status: "saved" });
    expect(mocks.saveProfilePhoto).toHaveBeenCalledWith({ session: "own", admin: "admin" }, "me", null);
    expect(await removeOwnPhotoAction()).toEqual({ status: "saved" });
  });

  it("needs a session", async () => {
    signIn(null);
    expect(await removeOwnPhotoAction()).toEqual({ status: "forbidden" });
  });
});
