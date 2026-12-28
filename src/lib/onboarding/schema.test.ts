import { describe, expect, it } from "vitest";

import { MESSAGES, bogotaToday, parseConsent, parseStep, stepsFor } from "./schema";

const ADULT_OK = { termsAccepted: true, dataPolicyAccepted: true };
const MINOR_OK = {
  ...ADULT_OK,
  guardianFullName: " Marta Gómez ",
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
        guardianFullName: MESSAGES.guardianNameRequired,
        guardianDocType: MESSAGES.docTypeRequired,
        guardianDocNumber: MESSAGES.docNumberRequired,
        guardianRelationship: MESSAGES.relationshipRequired,
        declarationAccepted: MESSAGES.declarationRequired,
      },
    });
    expect(parseConsent(MINOR_OK, true)).toEqual({
      success: true,
      data: {
        guardian: { fullName: "Marta Gómez", docType: "CC", docNumber: "52123456", relationship: "Madre" },
      },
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
    expect(parseStep("contacto", { phone: "", address: "", neighborhood: "", city: "" })).toEqual({
      success: false,
      fieldErrors: {
        address: MESSAGES.addressRequired,
        neighborhood: MESSAGES.neighborhoodRequired,
        city: MESSAGES.cityRequired,
      },
    });
    const filled = { address: "Calle 1", neighborhood: "Centro", city: "Fusagasugá" };
    expect(parseStep("contacto", { ...filled, phone: "300 123" })).toEqual({
      success: false,
      fieldErrors: { phone: MESSAGES.phoneInvalid },
    });
    expect(parseStep("contacto", { ...filled, phone: "300 123 4567" })).toEqual({
      success: true,
      data: { ...filled, phone: "3001234567" },
    });
    expect(parseStep("contacto", { ...filled, phone: "" })).toEqual({
      success: true,
      data: { ...filled, phone: null },
    });
  });

  it("requires the guardian phone and validates the optional second guardian", () => {
    const base = { relationship: "Madre", fullName: "Marta", phone: "", hasSecond: true };
    expect(parseStep("acudiente", base)).toEqual({
      success: false,
      fieldErrors: {
        phone: MESSAGES.guardianPhoneRequired,
        secondRelationship: MESSAGES.relationshipRequired,
        secondFullName: MESSAGES.secondGuardianNameRequired,
        secondPhone: MESSAGES.secondGuardianPhoneRequired,
      },
    });
    expect(parseStep("acudiente", { ...base, phone: "3101234567", hasSecond: false })).toEqual({
      success: true,
      data: { primary: { relationship: "Madre", fullName: "Marta", phone: "3101234567" }, second: null },
    });
  });

  it("requires the emergency contact", () => {
    expect(parseStep("emergencia", { emergencyName: "", emergencyPhone: "" })).toEqual({
      success: false,
      fieldErrors: {
        emergencyName: MESSAGES.emergencyNameRequired,
        emergencyPhone: MESSAGES.emergencyPhoneRequired,
      },
    });
  });

  it("keeps every health field optional and checks the blood type", () => {
    const empty = { eps: "", bloodType: "", allergies: "", conditions: "", medications: "" };
    expect(parseStep("salud", empty)).toEqual({
      success: true,
      data: { eps: null, bloodType: null, allergies: null, conditions: null, medications: null },
    });
    expect(parseStep("salud", { ...empty, bloodType: "Z+" })).toEqual({
      success: false,
      fieldErrors: { bloodType: MESSAGES.bloodTypeInvalid },
    });
  });

  it("computes today in America/Bogota", () => {
    // 2026-12-29 03:00 UTC is still 2026-12-28 in Bogotá (UTC-5).
    expect(bogotaToday(new Date("2026-12-29T03:00:00Z"))).toBe("2026-12-28");
  });
});
