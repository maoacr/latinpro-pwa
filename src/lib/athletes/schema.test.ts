import { describe, expect, it } from "vitest";

import {
  ATHLETE_MESSAGES,
  type AthleteFormValues,
  athleteFieldErrors,
  parseAthleteForm,
} from "./schema";

const DISCIPLINE = "8f1d3c2a-6b4e-4c1d-9a7b-2e5f6a7b8c9d";

function values(overrides: Partial<AthleteFormValues> = {}): AthleteFormValues {
  return {
    firstName: "María José",
    secondName: "",
    firstSurname: "De la Cruz",
    secondSurname: "",
    docType: "TI",
    docNumber: "1023456789",
    isAdult: false,
    disciplineId: "",
    modality: "",
    level: "",
    groupId: "",
    ...overrides,
  };
}

function errorsOf(input: AthleteFormValues) {
  const result = parseAthleteForm(input);
  expect(result.success).toBe(false);
  if (result.success) throw new Error("unreachable");
  return athleteFieldErrors(result.error);
}

describe("athlete create schema (S7; ADR-0006, ADR-0036)", () => {
  it("accepts only the required fields: first name, first surname, document type and number", () => {
    const result = parseAthleteForm(values());
    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data).toEqual({
      firstName: "María José",
      secondName: null,
      firstSurname: "De la Cruz",
      secondSurname: null,
      docType: "TI",
      docNumber: "1023456789",
      isAdult: false,
      enrollments: [],
      groupId: null,
    });
  });

  it("keeps the group only with a discipline, and refuses one that is not an id", () => {
    const group = "5f1d3c2a-6b4e-4c1d-9a7b-2e5f6a7b8c9d";
    const enrolled = { disciplineId: DISCIPLINE, modality: "recreational" };
    const groupOf = (input: AthleteFormValues) => {
      const result = parseAthleteForm(input);
      return result.success ? result.data.groupId : undefined;
    };
    expect(groupOf(values({ ...enrolled, groupId: group }))).toBe(group);
    expect(groupOf(values(enrolled))).toBeNull();
    expect(groupOf(values({ groupId: group }))).toBeNull();
    expect(errorsOf(values({ ...enrolled, groupId: "g2" }))).toEqual({ groupId: ATHLETE_MESSAGES.groupMismatch });
  });

  it("trims every text and keeps the optional second name and surname", () => {
    const result = parseAthleteForm(
      values({
        firstName: "  Sofía ",
        secondName: " Lucía ",
        firstSurname: " Ramírez ",
        secondSurname: " Gómez ",
        docNumber: " 123456 ",
        docType: "CC",
        isAdult: true,
      }),
    );
    expect(result.success && result.data).toMatchObject({
      firstName: "Sofía",
      secondName: "Lucía",
      firstSurname: "Ramírez",
      secondSurname: "Gómez",
      docType: "CC",
      docNumber: "123456",
      isAdult: true,
    });
  });

  it("requires first name, first surname, document type and number with Spanish messages", () => {
    expect(
      errorsOf(values({ firstName: " ", firstSurname: "", docType: "", docNumber: "" })),
    ).toEqual({
      firstName: ATHLETE_MESSAGES.firstNameRequired,
      firstSurname: ATHLETE_MESSAGES.firstSurnameRequired,
      docType: ATHLETE_MESSAGES.docTypeRequired,
      docNumber: ATHLETE_MESSAGES.docNumberRequired,
    });
    expect(ATHLETE_MESSAGES.firstNameRequired).toBe("Escribe el primer nombre.");
    expect(ATHLETE_MESSAGES.firstSurnameRequired).toBe("Escribe el primer apellido.");
    expect(ATHLETE_MESSAGES.docTypeRequired).toBe("Elige el tipo de documento.");
    expect(ATHLETE_MESSAGES.docNumberRequired).toBe("Escribe el número de documento.");
  });

  it("rejects names without letters (the username needs them)", () => {
    expect(errorsOf(values({ firstName: "123", firstSurname: "--" }))).toEqual({
      firstName: ATHLETE_MESSAGES.nameLetters,
      firstSurname: ATHLETE_MESSAGES.nameLetters,
    });
  });

  it("accepts CC, TI and RC, the document of a child under 7 (L83)", () => {
    for (const docType of ["CC", "TI", "RC"]) {
      const result = parseAthleteForm(values({ docType }));
      expect(result.success && result.data.docType).toBe(docType);
    }
    expect(errorsOf(values({ docType: "CE" }))).toEqual({
      docType: ATHLETE_MESSAGES.docTypeRequired,
    });
  });

  it("validates the document number: digits only, 6 to 15", () => {
    expect(errorsOf(values({ docNumber: "10.234.567" }))).toEqual({
      docNumber: ATHLETE_MESSAGES.docNumberDigits,
    });
    expect(errorsOf(values({ docNumber: "10723" }))).toEqual({
      docNumber: "Revisa el número: tiene menos dígitos de los requeridos.",
    });
    expect(errorsOf(values({ docNumber: "1234567890123456" }))).toEqual({
      docNumber: ATHLETE_MESSAGES.docNumberTooLong,
    });
    expect(parseAthleteForm(values({ docNumber: "123456" })).success).toBe(true);
    expect(parseAthleteForm(values({ docNumber: "123456789012345" })).success).toBe(true);
  });

  it("builds a competitive enrollment with its level", () => {
    const result = parseAthleteForm(
      values({ disciplineId: DISCIPLINE, modality: "competitive", level: "3" }),
    );
    expect(result.success && result.data.enrollments).toEqual([
      { disciplineId: DISCIPLINE, modality: "competitive", level: 3 },
    ]);
  });

  it("requires the level for competitive", () => {
    expect(errorsOf(values({ disciplineId: DISCIPLINE, modality: "competitive" }))).toEqual({
      level: "Elige el nivel.",
    });
  });

  it("accepts Prenivel and levels 1 to 5 only (L65)", () => {
    for (const level of ["-1", "6", "2.5"]) {
      expect(
        errorsOf(values({ disciplineId: DISCIPLINE, modality: "competitive", level })),
      ).toEqual({ level: ATHLETE_MESSAGES.levelRequired });
    }
    expect(
      parseAthleteForm(values({ disciplineId: DISCIPLINE, modality: "competitive", level: "0" })).data
        ?.enrollments[0]?.level,
    ).toBe(0);
    expect(
      parseAthleteForm(values({ disciplineId: DISCIPLINE, modality: "competitive", level: "5" }))
        .success,
    ).toBe(true);
  });

  it("stores recreational without level, even if one was sent", () => {
    const result = parseAthleteForm(
      values({ disciplineId: DISCIPLINE, modality: "recreational", level: "2" }),
    );
    expect(result.success && result.data.enrollments).toEqual([
      { disciplineId: DISCIPLINE, modality: "recreational", level: null },
    ]);
  });

  it("needs both discipline and modality for an enrollment", () => {
    expect(errorsOf(values({ disciplineId: DISCIPLINE }))).toEqual({
      modality: ATHLETE_MESSAGES.modalityRequired,
    });
    expect(errorsOf(values({ modality: "recreational" }))).toEqual({
      disciplineId: ATHLETE_MESSAGES.disciplineRequired,
    });
    expect(errorsOf(values({ disciplineId: "gimnasia", modality: "recreational" }))).toEqual({
      disciplineId: ATHLETE_MESSAGES.disciplineRequired,
    });
  });

  it("defaults Es adulta to false (minor by default, ADR-0021)", () => {
    const input = values();
    delete (input as Partial<AthleteFormValues>).isAdult;
    const result = parseAthleteForm(input);
    expect(result.success && result.data.isAdult).toBe(false);
  });

  it("bounds the length of the names", () => {
    expect(errorsOf(values({ firstName: "a".repeat(61) }))).toEqual({
      firstName: ATHLETE_MESSAGES.nameTooLong,
    });
  });
});
