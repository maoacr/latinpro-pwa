import { describe, expect, it } from "vitest";

import {
  PROFILE_MESSAGES,
  RETIRE_CONFIRMATION,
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

  it("changes modality and level with the same rule", () => {
    const toRecreational = parseEnrollmentChange({ modality: "recreational", level: "2" });
    expect(toRecreational.success && toRecreational.data).toEqual({ modality: "recreational", level: null });
    const toLevel = parseEnrollmentChange({ modality: "competitive", level: "5" });
    expect(toLevel.success && toLevel.data).toEqual({ modality: "competitive", level: 5 });
    expect(errors(parseEnrollmentChange({ modality: "competitive", level: "" }))).toEqual({
      level: ATHLETE_MESSAGES.levelRequired,
    });
  });
});

describe("status forms (ADR-0036: Inactiva / Retirada with a required reason)", () => {
  it("requires a reason to pass to Inactiva", () => {
    expect(errors(parseInactivateForm({ reason: "   " }))).toEqual({
      reason: PROFILE_MESSAGES.reasonRequired,
    });
    const parsed = parseInactivateForm({ reason: " Pausa por lesión " });
    expect(parsed.success && parsed.data).toEqual({ reason: "Pausa por lesión" });
  });

  it("limits the reason length", () => {
    expect(errors(parseInactivateForm({ reason: "a".repeat(301) }))).toEqual({
      reason: PROFILE_MESSAGES.reasonTooLong,
    });
  });

  it("requires the reason and the typed RETIRAR confirmation to retire", () => {
    expect(errors(parseRetireForm({ reason: "", confirmation: "" }))).toEqual({
      reason: PROFILE_MESSAGES.reasonRequired,
      confirmation: PROFILE_MESSAGES.confirmationRequired,
    });
    expect(errors(parseRetireForm({ reason: "Se mudó", confirmation: "retirar" }))).toEqual({
      confirmation: PROFILE_MESSAGES.confirmationRequired,
    });
    const parsed = parseRetireForm({ reason: "Se mudó", confirmation: ` ${RETIRE_CONFIRMATION} ` });
    expect(parsed.success && parsed.data).toEqual({ reason: "Se mudó" });
  });
});
