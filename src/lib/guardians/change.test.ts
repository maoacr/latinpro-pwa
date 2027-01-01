import { describe, expect, it } from "vitest";

import { MESSAGES, OTHER_GUARDIAN } from "@/lib/onboarding/schema";

import {
  CHANGE_MESSAGES,
  type Guardian,
  NOBODY_STAYS,
  emptyChange,
  leavesAsEmergency,
  outcomeOf,
  outcomeText,
  parseChange,
} from "./change";

const marta: Guardian = { id: "g1", name: "Marta Gómez", relationship: "Madre", phone: "3100000001", isMain: true };
const julio: Guardian = { id: "g2", name: "Julio Ríos", relationship: "Padre", phone: "3100000002", isMain: false };
const both = [marta, julio];

const carlos = {
  ...emptyChange([marta]),
  firstName: " Carlos ",
  firstSurname: "Ramírez",
  relationship: "Otro",
  phone: "310 555 0199",
  keepId: marta.id,
};

describe("the guardians after the change (L102)", () => {
  it("the one of now stays as the second one, or leaves", () => {
    expect(outcomeText(outcomeOf(both, { guardianId: julio.id, keepId: marta.id }))).toBe(
      "Marta Gómez queda como segundo acudiente.",
    );
    expect(outcomeText(outcomeOf(both, { guardianId: julio.id, keepId: NOBODY_STAYS }))).toBe(
      "Marta Gómez deja de ser acudiente.",
    );
  });

  it("with somebody new, never more than two", () => {
    expect(outcomeText(outcomeOf(both, { guardianId: OTHER_GUARDIAN, keepId: julio.id }))).toBe(
      "Julio Ríos queda como segundo acudiente. Marta Gómez deja de ser acudiente.",
    );
    expect(outcomeText(outcomeOf(both, { guardianId: OTHER_GUARDIAN, keepId: NOBODY_STAYS }))).toBe(
      "Marta Gómez y Julio Ríos dejan de ser acudientes.",
    );
  });

  it("knows when who leaves is the emergency contact, by phone or by name", () => {
    expect(leavesAsEmergency([marta], { name: "Mamá", phone: marta.phone })).toBe(true);
    expect(leavesAsEmergency([marta], { name: " marta gómez", phone: "3200000000" })).toBe(true);
    expect(leavesAsEmergency([julio], { name: marta.name, phone: marta.phone })).toBe(false);
    expect(leavesAsEmergency([marta], null)).toBe(false);
  });
});

describe("parseChange", () => {
  it("nobody is chosen before, but with one guardian it can only be somebody else", () => {
    expect(emptyChange(both).guardianId).toBe("");
    expect(emptyChange([marta]).guardianId).toBe(OTHER_GUARDIAN);
    expect(parseChange(emptyChange(both))).toEqual({
      success: false,
      fieldErrors: { guardianId: CHANGE_MESSAGES.guardianRequired, keepId: CHANGE_MESSAGES.keepRequired },
    });
  });

  it("a registered guardian needs nothing else, and what was written of somebody else does not go", () => {
    expect(parseChange({ ...carlos, guardianId: julio.id, keepId: NOBODY_STAYS })).toEqual({
      success: true,
      data: { guardianId: julio.id, keepId: null, other: null },
    });
  });

  it("another person needs names, relationship and phone", () => {
    expect(parseChange(carlos)).toEqual({
      success: true,
      data: {
        guardianId: null,
        keepId: marta.id,
        other: {
          firstName: "Carlos",
          secondName: null,
          firstSurname: "Ramírez",
          secondSurname: null,
          relationship: "Otro",
          phone: "3105550199",
        },
      },
    });
    expect(parseChange({ ...emptyChange([marta]), keepId: marta.id })).toEqual({
      success: false,
      fieldErrors: {
        firstName: MESSAGES.firstNameRequired,
        firstSurname: MESSAGES.firstSurnameRequired,
        relationship: MESSAGES.relationshipRequired,
        phone: MESSAGES.guardianPhoneRequired,
      },
    });
  });

  it.each([null, undefined, "x", {}, { guardianId: 1 }])("refuses %j", (values) => {
    expect(parseChange(values).success).toBe(false);
  });
});
