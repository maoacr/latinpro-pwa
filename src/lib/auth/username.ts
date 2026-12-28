/**
 * Username generation and internal email mapping (ADR-0006, ADR-0015).
 *
 * Pure functions: no I/O. The uniqueness check is injected (`isTaken`) so callers
 * decide where it runs (service-role client, tests). The database still enforces
 * uniqueness with `profiles.username unique` (ADR-0006: generation and check must be
 * atomic), so a caller that loses a race must retry.
 */

export type UsernameNames = {
  firstName: string;
  firstSurname: string;
  secondSurname?: string | null;
};

export type IsTaken = (username: string) => boolean | Promise<boolean>;

/**
 * Reserved subdomain for the internal, never-shown email of each account
 * (ADR-0015, ADR-0036). It has no mailbox and must never receive mail: email-based
 * flows (confirmation, password reset, magic links) stay disabled. Users only ever
 * see and type their username.
 */
export const INTERNAL_EMAIL_DOMAIN = "usuarios.somoslatinpro.com";

/** Safety cap for the numeric suffix loop, so a broken `isTaken` cannot spin forever. */
const MAX_NUMERIC_SUFFIX = 10_000;

const USERNAME_PATTERN = /^[a-z0-9]+$/;

/**
 * Normalizes one name part: trim, lowercase, remove accents (NFD), `ñ` → `n`, and drop
 * everything outside `a-z` (spaces, hyphens, apostrophes, digits, punctuation).
 */
export function normalizeNamePart(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/ñ/g, "n")
    .replace(/[^a-z]/g, "");
}

/**
 * Generates a free username (ADR-0006):
 *
 * 1. `firstname + firstsurname + first letter of second surname`;
 * 2. on collision, append more letters of the second surname one by one;
 * 3. when they run out, or there is no second surname, append a numeric suffix from 2.
 */
export async function generateUsername(
  names: UsernameNames,
  isTaken: IsTaken,
): Promise<string> {
  const first = normalizeNamePart(names.firstName ?? "");
  const firstSurname = normalizeNamePart(names.firstSurname ?? "");
  const secondSurname = normalizeNamePart(names.secondSurname ?? "");

  if (!first) throw new Error("El primer nombre debe contener al menos una letra.");
  if (!firstSurname) {
    throw new Error("El primer apellido debe contener al menos una letra.");
  }

  const base = first + firstSurname;

  let last = base;
  if (secondSurname) {
    for (let length = 1; length <= secondSurname.length; length += 1) {
      last = base + secondSurname.slice(0, length);
      if (!(await isTaken(last))) return last;
    }
  } else if (!(await isTaken(base))) {
    return base;
  }

  for (let suffix = 2; suffix <= MAX_NUMERIC_SUFFIX; suffix += 1) {
    const candidate = `${last}${suffix}`;
    if (!(await isTaken(candidate))) return candidate;
  }
  throw new Error(`No se encontró un usuario libre para "${last}".`);
}

/**
 * Normalizes what the user typed in the login form: trim and lowercase. Nothing else
 * is removed, so a username outside the `a-z0-9` format stays invalid.
 */
export function normalizeUsername(value: string): string {
  return value.trim().toLowerCase();
}

/** Internal email of an account, on the reserved domain (ADR-0015). */
export function internalEmailFor(username: string): string {
  if (!USERNAME_PATTERN.test(username)) {
    throw new Error(`Usuario inválido: "${username}".`);
  }
  return `${username}@${INTERNAL_EMAIL_DOMAIN}`;
}
