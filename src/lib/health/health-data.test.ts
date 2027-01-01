import { describe, expect, it } from "vitest";

import { hasHealthAlert, hasHealthData, isReported, toHealthColumns, toHealthData } from "./health-data";

const NOTHING = toHealthData(null);

describe("health alerts", () => {
  it.each([null, "", "   ", "-", "No", "NINGUNA", "Ninguno.", "n/a", "No aplica", "nada"])("%j reports nothing", (answer) =>
    expect(isReported(answer)).toBe(false),
  );

  it.each(["Penicilina", "Asma", "No puede comer maní", "Ninguna, solo al polvo", "no sé", "¿?a"])(
    "%j is a report: when in doubt, it alerts",
    (answer) => expect(isReported(answer)).toBe(true),
  );

  it("alerts for an allergy, an injury, a condition or a medication, also in the text of before L104", () => {
    expect(hasHealthAlert(NOTHING)).toBe(false);
    expect(hasHealthAlert({ ...NOTHING, allergies: "Ninguna" })).toBe(false);
    expect(hasHealthAlert({ ...NOTHING, allergies: "Ninguna", medications: "Salbutamol" })).toBe(true);
    expect(hasHealthAlert({ ...NOTHING, injuries: [{ name: "Esguince", date: "2020" }] })).toBe(true);
    expect(hasHealthAlert({ ...NOTHING, medicalConditions: "Asma" })).toBe(true);
    expect(hasHealthAlert({ ...NOTHING, earlierText: "Asma" })).toBe(true);
  });

  it("tells who reported nothing from who did", () => {
    expect(hasHealthData(NOTHING)).toBe(false);
    expect(hasHealthData({ ...NOTHING, allergies: "Ninguna" })).toBe(true);
    expect(hasHealthData({ ...NOTHING, bloodType: "O+" })).toBe(true);
    expect(hasHealthData({ ...NOTHING, injuries: [{ name: "Esguince", date: "2020" }] })).toBe(true);
    expect(hasHealthData({ ...NOTHING, medicalConditions: "Asma" })).toBe(true);
  });
});

it("a row reads and writes back the same, whatever order the database keeps the keys in", () => {
  const row = {
    eps: "Sanitas",
    blood_type: "O+",
    allergies: null,
    medications: null,
    conditions: "Asma",
    injuries: [{ date: "2024-03", name: "Esguince" }],
    medical_conditions: null,
  };
  expect(JSON.stringify(toHealthColumns(toHealthData(row)))).toBe(
    JSON.stringify({ ...row, injuries: [{ name: "Esguince", date: "2024-03" }] }),
  );
});
