import { describe, expect, it } from "vitest";

import { EMPTY_INJURY, INJURY_MESSAGES, UNKNOWN_MONTH } from "@/lib/health/injuries";

import { ADDRESS_MESSAGES } from "@/lib/address/address";

import { EMPTY_STEP_VALUES, MESSAGES, OTHER_GUARDIAN, bogotaToday, parseConsent, parseStep, stepsFor } from "./schema";

const ADULT_OK = { termsAccepted: true, dataPolicyAccepted: true };
const MINOR_OK = {
  ...ADULT_OK,
  guardianId: OTHER_GUARDIAN,
  guardianFirstName: " Marta ",
  guardianSecondName: "",
  guardianFirstSurname: "Gómez",
  guardianSecondSurname: "Ruiz",
  guardianDocType: "CC",
  guardianDocNumber: "52123456",
  guardianRelationship: "Madre",
  declarationAccepted: true,
};

describe("parseConsent (ADR-0021)", () => {
  it("requires the two separate acceptances", () => {
    expect(parseConsent({ termsAccepted: false, dataPolicyAccepted: false }, false)).toEqual({
      success: false,
      fieldErrors: {
        termsAccepted: MESSAGES.termsRequired,
        dataPolicyAccepted: MESSAGES.dataPolicyRequired,
      },
    });
    expect(parseConsent(ADULT_OK, false)).toEqual({ success: true, data: { guardian: null } });
  });

  it("requires the guardian data and the declaration for minors", () => {
    expect(parseConsent(ADULT_OK, true)).toEqual({
      success: false,
      fieldErrors: {
        guardianId: MESSAGES.guardianRequired,
        guardianFirstName: MESSAGES.firstNameRequired,
        guardianFirstSurname: MESSAGES.firstSurnameRequired,
        guardianDocType: MESSAGES.docTypeRequired,
        guardianDocNumber: MESSAGES.docNumberRequired,
        guardianRelationship: MESSAGES.relationshipRequired,
        declarationAccepted: MESSAGES.declarationRequired,
      },
    });
    expect(parseConsent(MINOR_OK, true)).toEqual({
      success: true,
      data: {
        guardian: {
          id: null,
          keepId: null,
          name: { firstName: "Marta", secondName: null, firstSurname: "Gómez", secondSurname: "Ruiz" },
          docType: "CC",
          docNumber: "52123456",
          relationship: "Madre",
        },
      },
    });
  });

  it("says which registered guardian accepts, and who stays when it is somebody else (L101)", () => {
    const id = "11111111-1111-4111-8111-111111111111";
    expect(parseConsent({ ...MINOR_OK, guardianId: id }, true)).toMatchObject({
      success: true,
      data: { guardian: { id, keepId: null } },
    });
    const other = { ...MINOR_OK, keepGuardianId: "" };
    expect(parseConsent(other, true, { asksWhoStays: true })).toEqual({
      success: false,
      fieldErrors: { keepGuardianId: MESSAGES.keepGuardianRequired },
    });
    expect(parseConsent({ ...other, keepGuardianId: id }, true, { asksWhoStays: true })).toMatchObject({
      success: true,
      data: { guardian: { id: null, keepId: id } },
    });
  });

  it("does not take a civil registry from the guardian, who is an adult (L83)", () => {
    expect(parseConsent({ ...MINOR_OK, guardianDocType: "RC" }, true)).toEqual({
      success: false,
      fieldErrors: { guardianDocType: MESSAGES.docTypeRequired },
    });
  });

  it("validates the guardian document number (digits, 6 to 15)", () => {
    const errorOf = (guardianDocNumber: string) => {
      const result = parseConsent({ ...MINOR_OK, guardianDocNumber }, true);
      return result.success ? null : result.fieldErrors.guardianDocNumber;
    };
    expect(errorOf("52.123.456")).toBe(MESSAGES.docNumberDigits);
    expect(errorOf("12345")).toBe(MESSAGES.docNumberTooShort);
    expect(errorOf("1234567890123456")).toBe(MESSAGES.docNumberTooLong);
    expect(errorOf("123456")).toBeNull();
  });
});

describe("personal data steps (ADR-0022)", () => {
  it("has 6 steps for minors and 5 (no guardian) for adults, without plan or install steps", () => {
    expect(stepsFor(true)).toEqual(["identidad", "contacto", "acudiente", "emergencia", "salud", "resumen"]);
    expect(stepsFor(false)).toEqual(["identidad", "contacto", "emergencia", "salud", "resumen"]);
  });

  it("requires a valid, past date of birth", () => {
    const today = "2026-12-28";
    const errorOf = (birthDate: string) => {
      const result = parseStep("identidad", { secondName: "", secondSurname: "", birthDate }, today);
      return result.success ? null : result.fieldErrors.birthDate;
    };
    expect(errorOf("")).toBe(MESSAGES.birthDateRequired);
    expect(errorOf("2026-12-29")).toBe(MESSAGES.birthDateInvalid);
    expect(errorOf("2014-02-30")).toBe(MESSAGES.birthDateInvalid);
    expect(errorOf("1899-12-31")).toBe(MESSAGES.birthDateInvalid);
    expect(errorOf("2026-12-28")).toBeNull();
    expect(parseStep("identidad", { secondName: " ", secondSurname: "Peña", birthDate: "2014-03-14" }, today)).toEqual({
      success: true,
      data: { secondName: null, secondSurname: "Peña", birthDate: "2014-03-14" },
    });
  });

  it("requires address, neighborhood and city; the phone is optional but must have 10 digits", () => {
    const empty = EMPTY_STEP_VALUES.contacto;
    expect(parseStep("contacto", empty)).toEqual({
      success: false,
      fieldErrors: {
        roadType: ADDRESS_MESSAGES.roadTypeRequired,
        roadNumber: ADDRESS_MESSAGES.roadNumberRequired,
        crossNumber: ADDRESS_MESSAGES.crossNumberRequired,
        plate: ADDRESS_MESSAGES.plateRequired,
        placeType: ADDRESS_MESSAGES.placeTypeRequired,
        neighborhood: MESSAGES.neighborhoodRequired,
        city: MESSAGES.cityRequired,
      },
    });
    const filled = {
      ...empty,
      roadType: "calle",
      roadNumber: "8",
      crossNumber: "5",
      plate: "23",
      placeType: "house",
      neighborhood: "Centro",
      city: "Fusagasugá",
    };
    expect(parseStep("contacto", { ...filled, phone: "300 123" })).toEqual({
      success: false,
      fieldErrors: { phone: MESSAGES.phoneInvalid },
    });
    const saved = parseStep("contacto", { ...filled, phone: "300 123 4567" });
    expect(saved).toMatchObject({
      success: true,
      data: {
        phone: "3001234567",
        neighborhood: "Centro",
        city: "Fusagasugá",
        address: { roadType: "calle", roadNumber: "8", roadSuffix: null, plate: "23", placeType: "house" },
      },
    });
    expect(parseStep("contacto", filled)).toMatchObject({ success: true, data: { phone: null } });
  });

  it("rejects values that are not a form", () => {
    expect(parseStep("contacto", null).success).toBe(false);
    expect(parseStep("acudiente", "x").success).toBe(false);
  });

  it("asks the same of the guardian and of the optional second one", () => {
    const empty = EMPTY_STEP_VALUES.acudiente;
    expect(parseStep("acudiente", { ...empty, hasSecond: true })).toEqual({
      success: false,
      fieldErrors: {
        relationship: MESSAGES.relationshipRequired,
        firstName: MESSAGES.firstNameRequired,
        firstSurname: MESSAGES.firstSurnameRequired,
        phone: MESSAGES.guardianPhoneRequired,
        secondRelationship: MESSAGES.relationshipRequired,
        secondFirstName: MESSAGES.firstNameRequired,
        secondFirstSurname: MESSAGES.firstSurnameRequired,
        secondPhone: MESSAGES.secondGuardianPhoneRequired,
      },
    });
    const one = { ...empty, relationship: "Madre", firstName: "Marta", firstSurname: "Ruiz", phone: "310 123 4567" };
    const marta = {
      name: { firstName: "Marta", secondName: null, firstSurname: "Ruiz", secondSurname: null },
      relationship: "Madre",
      phone: "3101234567",
    };
    expect(parseStep("acudiente", one)).toEqual({ success: true, data: { primary: marta, second: null } });
    expect(
      parseStep("acudiente", {
        ...one,
        hasSecond: true,
        secondRelationship: "Padre",
        secondFirstName: "Luis",
        secondSecondName: "Ángel",
        secondFirstSurname: "Peña",
        secondPhone: "3209876543",
      }),
    ).toEqual({
      success: true,
      data: {
        primary: marta,
        second: {
          name: { firstName: "Luis", secondName: "Ángel", firstSurname: "Peña", secondSurname: null },
          relationship: "Padre",
          phone: "3209876543",
        },
      },
    });
  });

  it("requires the emergency contact", () => {
    expect(parseStep("emergencia", EMPTY_STEP_VALUES.emergencia)).toEqual({
      success: false,
      fieldErrors: {
        emergencyFirstName: MESSAGES.firstNameRequired,
        emergencyFirstSurname: MESSAGES.firstSurnameRequired,
        emergencyPhone: MESSAGES.emergencyPhoneRequired,
      },
    });
  });

  const noHealth = EMPTY_STEP_VALUES.salud;
  const HEALTH = {
    eps: null,
    bloodType: null,
    allergies: null,
    medications: null,
    injuries: [],
    medicalConditions: null,
    earlierText: null,
  };
  const ankle = { name: " Esguince de tobillo ", month: "10", year: "2026", day: "" };
  const wrist = { name: "Fractura de muñeca", month: UNKNOWN_MONTH, year: "2024", day: "" };
  const parseHealth = (values: object, birthDate: string | null = "2014-03-14") =>
    parseStep("salud", { ...noHealth, ...values }, "2027-01-01", birthDate);

  it("keeps every health field optional and checks the blood type", () => {
    expect(parseStep("salud", noHealth)).toEqual({ success: true, data: HEALTH });
    expect(parseStep("salud", { ...noHealth, bloodType: "Z+" })).toEqual({
      success: false,
      fieldErrors: { bloodType: MESSAGES.bloodTypeInvalid },
    });
  });

  it("health: what stayed written under a switch that is off does not count, not even to complain about it (L104)", () => {
    expect(parseHealth({ injuries: [EMPTY_INJURY], medicalConditions: "Asma" })).toEqual({ success: true, data: HEALTH });
  });

  it("health: a switch that is on keeps each injury, the most recent first, and the conditions", () => {
    expect(
      parseHealth({ hasInjuries: true, injuries: [wrist, ankle], hasConditions: true, medicalConditions: " Asma " }),
    ).toEqual({
      success: true,
      data: {
        ...HEALTH,
        injuries: [
          { name: "Esguince de tobillo", date: "2026-10" },
          { name: "Fractura de muñeca", date: "2024" },
        ],
        medicalConditions: "Asma",
      },
    });
  });

  it("health: a switch that is on asks for its details, each error in its field and together with the others", () => {
    expect(
      parseHealth({
        allergies: "x".repeat(501),
        hasInjuries: true,
        injuries: [ankle, { ...EMPTY_INJURY, name: "Golpe" }, { ...ankle, year: "2010" }],
        hasConditions: true,
      }),
    ).toEqual({
      success: false,
      fieldErrors: {
        allergies: MESSAGES.tooLong(500),
        "injuries.1.month": INJURY_MESSAGES.monthRequired,
        "injuries.1.year": INJURY_MESSAGES.yearRequired,
        "injuries.2.year": INJURY_MESSAGES.beforeBirth,
        medicalConditions: MESSAGES.medicalConditionsRequired,
      },
    });
    expect(parseHealth({ hasInjuries: true })).toEqual({
      success: false,
      fieldErrors: { hasInjuries: MESSAGES.injuriesRequired },
    });
  });

  it("health: what she wrote before stays as it is, whatever she switches on", () => {
    const earlierText = "Asma y un esguince";
    expect(parseHealth({ earlierText })).toEqual({
      success: true,
      data: { ...HEALTH, earlierText },
    });
  });

  it.each([null, "x", { ...noHealth, injuries: "x" }, { ...noHealth, hasInjuries: "maybe" }, { ...noHealth, injuries: Array(21).fill(ankle) }])(
    "health: refuses what the form never sends (%#)",
    (values) => expect(parseStep("salud", values).success).toBe(false),
  );

  it("computes today in America/Bogota", () => {
    // 2026-12-29 03:00 UTC is still 2026-12-28 in Bogotá (UTC-5).
    expect(bogotaToday(new Date("2026-12-29T03:00:00Z"))).toBe("2026-12-28");
  });
});
