import { describe, expect, it } from "vitest";

import {
  PROFILE_MESSAGES,
  RETIRE_CONFIRMATION,
  effectiveFromBeforeRegistration,
  parseDetailsForm,
  parseEnrollmentChange,
  parseEnrollmentForm,
  parseInactivateForm,
  parseRetireForm,
  profileFieldErrors,
} from "./profile-schema";
import { ATHLETE_MESSAGES } from "./schema";

const DISCIPLINE = "8f1d3c2a-6b4e-4c1d-9a7b-2e5f6a7b8c9d";

function errors(result: ReturnType<typeof parseRetireForm> | { success: boolean; error?: unknown }) {
  expect(result.success).toBe(false);
  return profileFieldErrors((result as { error: Parameters<typeof profileFieldErrors>[0] }).error);
}

describe("details form (S8: names and 'Es adulta', never username or document)", () => {
  it("trims names, turns empty optional parts into null and keeps the adult flag", () => {
    const parsed = parseDetailsForm({
      firstName: "  Sofía ",
      secondName: "",
      firstSurname: "Ramírez",
      secondSurname: " ",
      isAdult: true,
    });
    expect(parsed.success && parsed.data).toEqual({
      firstName: "Sofía",
      secondName: null,
      firstSurname: "Ramírez",
      secondSurname: null,
      isAdult: true,
    });
  });

  it("requires the first name and first surname with letters", () => {
    expect(
      errors(
        parseDetailsForm({ firstName: "", secondName: "", firstSurname: "123", secondSurname: "", isAdult: false }),
      ),
    ).toEqual({
      firstName: ATHLETE_MESSAGES.firstNameRequired,
      firstSurname: ATHLETE_MESSAGES.nameLetters,
    });
  });

  it("ignores username and document fields if a client sends them", () => {
    const parsed = parseDetailsForm({
      firstName: "Sofía",
      secondName: "",
      firstSurname: "Ramírez",
      secondSurname: "",
      isAdult: false,
      username: "hack",
      docNumber: "1",
    });
    expect(parsed.success && Object.keys(parsed.data).sort()).toEqual([
      "firstName",
      "firstSurname",
      "isAdult",
      "secondName",
      "secondSurname",
    ]);
  });
});

describe("enrollment forms (ADR-0009: level 1-5 for competitive, none for recreational)", () => {
  it("adds a competitive enrollment with its level", () => {
    const parsed = parseEnrollmentForm({ disciplineId: DISCIPLINE, modality: "competitive", level: "3" });
    expect(parsed.success && parsed.data).toEqual({
      disciplineId: DISCIPLINE,
      modality: "competitive",
      level: 3,
    });
  });

  it("drops the level of a recreational enrollment", () => {
    const parsed = parseEnrollmentForm({ disciplineId: DISCIPLINE, modality: "recreational", level: "3" });
    expect(parsed.success && parsed.data).toEqual({
      disciplineId: DISCIPLINE,
      modality: "recreational",
      level: null,
    });
  });

  it("requires discipline, modality and, for competitive, a level", () => {
    expect(errors(parseEnrollmentForm({ disciplineId: "", modality: "", level: "" }))).toEqual({
      disciplineId: ATHLETE_MESSAGES.disciplineRequired,
      modality: ATHLETE_MESSAGES.modalityRequired,
    });
    expect(
      errors(parseEnrollmentForm({ disciplineId: DISCIPLINE, modality: "competitive", level: "6" })),
    ).toEqual({ level: ATHLETE_MESSAGES.levelRequired });
  });

  it("changes modality and level with the same rule and an 'Aplica desde' date", () => {
    const toRecreational = parseEnrollmentChange({
      modality: "recreational",
      level: "2",
      effectiveFrom: "2020-01-15",
    });
    expect(toRecreational.success && toRecreational.data).toEqual({
      modality: "recreational",
      level: null,
      effectiveFrom: "2020-01-15",
    });
    const toLevel = parseEnrollmentChange({ modality: "competitive", level: "5", effectiveFrom: "2999-02-01" });
    expect(toLevel.success && toLevel.data).toEqual({
      modality: "competitive",
      level: 5,
      effectiveFrom: "2999-02-01",
    });
    expect(
      errors(parseEnrollmentChange({ modality: "competitive", level: "", effectiveFrom: "2020-01-15" })),
    ).toEqual({ level: ATHLETE_MESSAGES.levelRequired });
  });

  it("rejects an 'Aplica desde' earlier than the registration date with its message (S11)", () => {
    expect(
      errors(parseEnrollmentChange({ modality: "competitive", level: "3", effectiveFrom: "2020-01-14" }, "2020-01-15")),
    ).toEqual({ effectiveFrom: "La fecha no puede ser anterior al alta de la deportista: 15 de enero de 2020." });
    expect(effectiveFromBeforeRegistration("2020-01-15")).toBe(
      "La fecha no puede ser anterior al alta de la deportista: 15 de enero de 2020.",
    );
    const sameDay = parseEnrollmentChange({ modality: "competitive", level: "3", effectiveFrom: "2020-01-15" }, "2020-01-15");
    expect(sameDay.success && sameDay.data.effectiveFrom).toBe("2020-01-15");
    const future = parseEnrollmentChange({ modality: "competitive", level: "3", effectiveFrom: "2999-01-01" }, "2020-01-15");
    expect(future.success).toBe(true);
  });

  it("requires a real 'Aplica desde' date (past and future allowed)", () => {
    for (const effectiveFrom of ["", "2026-02-30", "15/01/2020", undefined]) {
      expect(errors(parseEnrollmentChange({ modality: "competitive", level: "3", effectiveFrom }))).toEqual({
        effectiveFrom: PROFILE_MESSAGES.effectiveFromRequired,
      });
    }
  });
});

describe("status forms (S10, ADR-0036: Inactiva / Retirada with a listed reason)", () => {
  it("accepts each listed reason without free text", () => {
    for (const reasonKind of ["injury", "city_change", "economic", "academy_change"]) {
      const parsed = parseInactivateForm({ reasonKind, reasonText: "ignored" });
      expect(parsed.success && parsed.data).toEqual({ reasonKind, reason: null });
    }
  });

  it("requires choosing a reason from the list", () => {
    expect(errors(parseInactivateForm({ reasonKind: "", reasonText: "" }))).toEqual({
      reasonKind: PROFILE_MESSAGES.reasonKindRequired,
    });
    expect(errors(parseInactivateForm({ reasonKind: "bored", reasonText: "" }))).toEqual({
      reasonKind: PROFILE_MESSAGES.reasonKindRequired,
    });
  });

  it("'Otro' requires its free text, trimmed and limited", () => {
    expect(errors(parseInactivateForm({ reasonKind: "other", reasonText: "   " }))).toEqual({
      reasonText: PROFILE_MESSAGES.reasonRequired,
    });
    expect(errors(parseInactivateForm({ reasonKind: "other", reasonText: "a".repeat(301) }))).toEqual({
      reasonText: PROFILE_MESSAGES.reasonTooLong,
    });
    const parsed = parseInactivateForm({ reasonKind: "other", reasonText: " Pausa por viaje " });
    expect(parsed.success && parsed.data).toEqual({ reasonKind: "other", reason: "Pausa por viaje" });
  });

  it("requires the reason and the typed RETIRAR confirmation to retire", () => {
    expect(errors(parseRetireForm({ reasonKind: "", reasonText: "", confirmation: "" }))).toEqual({
      reasonKind: PROFILE_MESSAGES.reasonKindRequired,
      confirmation: PROFILE_MESSAGES.confirmationRequired,
    });
    expect(
      errors(parseRetireForm({ reasonKind: "other", reasonText: "", confirmation: "retirar" })),
    ).toEqual({
      reasonText: PROFILE_MESSAGES.reasonRequired,
      confirmation: PROFILE_MESSAGES.confirmationRequired,
    });
    const listed = parseRetireForm({
      reasonKind: "city_change",
      reasonText: "",
      confirmation: ` ${RETIRE_CONFIRMATION} `,
    });
    expect(listed.success && listed.data).toEqual({ reasonKind: "city_change", reason: null });
    const other = parseRetireForm({ reasonKind: "other", reasonText: "Se fue", confirmation: RETIRE_CONFIRMATION });
    expect(other.success && other.data).toEqual({ reasonKind: "other", reason: "Se fue" });
  });
});
