import { fold } from "@/lib/text/fold";

import { type Injury, readInjuries } from "./injuries";

/*
 * Health data of an athlete (ADR-0022), as her coach and the admin read it. It is optional and
 * sensitive: what is empty was not reported, which is not the same as not having it.
 */

export type HealthData = {
  allergies: string | null;
  medications: string | null;
  eps: string | null;
  bloodType: string | null;
  /** The most recent first. */
  injuries: Injury[];
  medicalConditions: string | null;
  /** What she wrote when conditions and injuries were one open text (L104), until she sorts it. */
  earlierText: string | null;
};

/** Columns of `health_data`, named one by one. */
export const HEALTH_SELECT =
  "eps, blood_type, allergies, medications, conditions, injuries, medical_conditions";

export type HealthRow = {
  eps: string | null;
  blood_type: string | null;
  allergies: string | null;
  medications: string | null;
  conditions: string | null;
  injuries: unknown;
  medical_conditions: string | null;
};

/** An athlete who never saved the step has no row: nothing is answered. */
export function toHealthData(row: HealthRow | null): HealthData {
  return {
    allergies: row?.allergies ?? null,
    medications: row?.medications ?? null,
    eps: row?.eps ?? null,
    bloodType: row?.blood_type ?? null,
    injuries: readInjuries(row?.injuries),
    medicalConditions: row?.medical_conditions ?? null,
    earlierText: row?.conditions ?? null,
  };
}

export const toHealthColumns = (health: HealthData) => ({
  eps: health.eps,
  blood_type: health.bloodType,
  allergies: health.allergies,
  medications: health.medications,
  conditions: health.earlierText,
  injuries: health.injuries.length ? health.injuries : null,
  medical_conditions: health.medicalConditions,
});

/**
 * Whole answers that mean "nothing to report". Anything longer counts as a report: it is
 * better to open a profile for nothing than to miss an allergy.
 */
const NOTHING = new Set(["no", "ninguna", "ninguno", "ningun", "nada", "no aplica", "no tiene", "no tengo", "na", "n a"]);

export function isReported(answer: string | null): answer is string {
  if (!answer?.trim()) return false;
  const folded = fold(answer);
  return folded !== "" && !NOTHING.has(folded);
}

/** An allergy, an injury, a condition or a medication. The insurer and the blood type are not alerts. */
export function hasHealthAlert(health: Omit<HealthData, "eps" | "bloodType">): boolean {
  const { allergies, medications, medicalConditions, earlierText, injuries } = health;
  return injuries.length > 0 || [allergies, medications, medicalConditions, earlierText].some(isReported);
}

/** Whether she reported anything: the step is optional, and silence is not "she has nothing". */
export function hasHealthData(health: HealthData): boolean {
  return Object.values(health).some((answer) => (typeof answer === "string" ? answer.trim() : answer?.length));
}
