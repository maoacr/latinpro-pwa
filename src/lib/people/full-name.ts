/*
 * Names in four parts: first and second name, first and second surname. The first of each is
 * required. The whole name is always built from the parts (same rule as the database function
 * `person_full_name`).
 */

export type PersonName = {
  firstName: string;
  secondName: string | null;
  firstSurname: string;
  secondSurname: string | null;
};

export type PersonNameValues = Record<keyof PersonName, string>;

export const EMPTY_NAME: PersonNameValues = {
  firstName: "",
  secondName: "",
  firstSurname: "",
  secondSurname: "",
};

export function fullName({ firstName, secondName, firstSurname, secondSurname }: PersonName): string {
  return [firstName, secondName, firstSurname, secondSurname].filter(Boolean).join(" ");
}

const PARTICLES = new Set(["de", "del", "la", "las", "lo", "los", "san", "santa", "y"]);

/**
 * Parts of a name that was stored in one field. Only the two readings without doubt are
 * filled in (name and surname; two names and two surnames); any other is left for the person
 * to write, because "Ana María Ruiz" and "Ana Ruiz Gómez" cannot be told apart.
 */
export function splitFullName(name: string): PersonNameValues {
  const words = name.trim().split(/\s+/);
  if (words.some((word) => PARTICLES.has(word.toLocaleLowerCase("es-CO")))) return EMPTY_NAME;
  if (words.length === 2) return { ...EMPTY_NAME, firstName: words[0], firstSurname: words[1] };
  if (words.length === 4) {
    return { firstName: words[0], secondName: words[1], firstSurname: words[2], secondSurname: words[3] };
  }
  return EMPTY_NAME;
}

/** Form values of a stored name: its parts, or what can be read from the single field. */
export function nameValues(
  parts: { [K in keyof PersonName]: string | null },
  storedFullName: string | null | undefined,
): PersonNameValues {
  if (!parts.firstName) return storedFullName ? splitFullName(storedFullName) : EMPTY_NAME;
  return {
    firstName: parts.firstName,
    secondName: parts.secondName ?? "",
    firstSurname: parts.firstSurname ?? "",
    secondSurname: parts.secondSurname ?? "",
  };
}
