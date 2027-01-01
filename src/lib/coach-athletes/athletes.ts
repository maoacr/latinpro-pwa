import type { Slot } from "@/lib/groups/week";
import type { HealthData } from "@/lib/health/health-data";
import { fold } from "@/lib/text/fold";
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
  /** What she trains with this coach: her own level in each group. */
  training: TrainingLabelSource[];
  /** Null until she fills in her data. */
  emergency: EmergencyContact | null;
  /** She reported something. The list says only that: what it is stays in her profile. */
  hasHealthAlert: boolean;
};

export type ContactData = {
  phone: string | null;
  address: string | null;
  neighborhood: string | null;
  city: string | null;
};

export type CoachAthleteProfile = CoachAthlete & {
  initials: string;
  /** Her groups with this coach. */
  groups: Array<{ id: string; name: string; slots: Slot[] }>;
  contact: ContactData;
  health: HealthData;
};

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
