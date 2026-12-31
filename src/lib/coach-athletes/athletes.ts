import type { Slot } from "@/lib/groups/week";
import { type TrainingLabelSource, compareLevels, scopeShortLabel } from "@/lib/training/scope";

/*
 * The athletes of a coach (ADR-0036, brief 5.3): what the list and the profile show, and the
 * rules that both share. Never the document number, which is also the password, nor the
 * photo or the payments.
 */

export type EmergencyContact = { name: string; phone: string };

export type CoachAthlete = {
  id: string;
  name: string;
  /** What she trains with this coach, one per group. */
  training: TrainingLabelSource[];
  /** Null until she fills in her data. */
  emergency: EmergencyContact | null;
  /** She reported something. The list says only that: what it is stays in her profile. */
  hasHealthAlert: boolean;
};

export type HealthData = {
  allergies: string | null;
  conditions: string | null;
  medications: string | null;
  eps: string | null;
  bloodType: string | null;
};

export type ContactData = {
  phone: string | null;
  address: string | null;
  neighborhood: string | null;
  city: string | null;
};

export type CoachAthleteProfile = Omit<CoachAthlete, "training"> & {
  initials: string;
  /** Her groups with this coach. */
  groups: Array<TrainingLabelSource & { id: string; name: string; slots: Slot[] }>;
  contact: ContactData;
  health: HealthData;
};

/* -- Health ------------------------------------------------------------------------- */

/**
 * Whole answers that mean "nothing to report". Anything longer counts as a report: it is
 * better to open a profile for nothing than to miss an allergy.
 */
const NOTHING = new Set(["no", "ninguna", "ninguno", "ningun", "nada", "no aplica", "no tiene", "no tengo", "na", "n a"]);

/** Lowercase, without accents or punctuation. */
function fold(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

export function isReported(answer: string | null): answer is string {
  if (!answer?.trim()) return false;
  const folded = fold(answer);
  return folded !== "" && !NOTHING.has(folded);
}

/** An allergy, a condition or a medication. The insurer and the blood type are not alerts. */
export function hasHealthAlert({ allergies, conditions, medications }: Omit<HealthData, "eps" | "bloodType">): boolean {
  return [allergies, conditions, medications].some(isReported);
}

/** Whether she answered anything: the step is optional, and silence is not "she has nothing". */
export function hasHealthData(health: HealthData): boolean {
  return Object.values(health).some((answer) => Boolean(answer?.trim()));
}

/* -- Phones ------------------------------------------------------------------------- */

const MOBILE = /^(\d{3})(\d{3})(\d{4})$/;

/** Colombian mobiles with their country code, so the call also works on a foreign line. */
export function telHref(phone: string): string {
  return MOBILE.test(phone) ? `tel:+57${phone}` : `tel:${phone.replace(/[^\d+]/g, "")}`;
}

/** "300 123 4567" */
export function phoneText(phone: string): string {
  return phone.replace(MOBILE, "$1 $2 $3");
}

/* -- Search and filter, in the browser ---------------------------------------------- */

/** "Nivel 2", "Recreativo" or "Porras", in the order of the levels and only the ones she has. */
export function trainingFilters(athletes: readonly Pick<CoachAthlete, "training">[]): string[] {
  const training = athletes.flatMap((athlete) => athlete.training);
  const levels = new Map(training.map((item) => [scopeShortLabel(item), item.hasLevels ? item.level : Infinity]));
  return [...levels]
    .sort(([nameA, a], [nameB, b]) =>
      a === Infinity || b === Infinity
        ? Number(a === Infinity) - Number(b === Infinity) || nameA.localeCompare(nameB, "es")
        : compareLevels(a, b),
    )
    .map(([label]) => label);
}

/** Every word of the search begins a word of the name; `training` is one of `trainingFilters`. */
export function filterAthletes<A extends Pick<CoachAthlete, "name" | "training">>(
  athletes: readonly A[],
  { query, training }: { query: string; training: string | null },
): A[] {
  const terms = fold(query).split(" ").filter(Boolean);
  return athletes.filter((athlete) => {
    const words = fold(athlete.name).split(" ");
    return (
      terms.every((term) => words.some((word) => word.startsWith(term))) &&
      (training === null || athlete.training.some((item) => scopeShortLabel(item) === training))
    );
  });
}
