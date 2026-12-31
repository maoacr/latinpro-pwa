const ADULT_AGE = 18;

/** Last birth date of an adult on `today` ("YYYY-MM-DD"): the same rule as athlete_alerts(). */
function adultSince(today: string): string {
  const [year, month, day] = today.split("-").map(Number);
  const lastDay = new Date(Date.UTC(year - ADULT_AGE, month, 0)).getUTCDate();
  return new Date(Date.UTC(year - ADULT_AGE, month - 1, Math.min(day, lastDay))).toISOString().slice(0, 10);
}

/**
 * Whether a birth date contradicts what the account says (ADR-0021, ADR-0022): the academy marks
 * who is a minor, and a new date never changes the mark, it asks for a review.
 */
export function contradictsMinorMark(birthDate: string, isMinor: boolean, today: string): boolean {
  if (!birthDate) return false;
  const isAdult = birthDate <= adultSince(today);
  return isAdult === isMinor;
}

/** Whole years on `today`; both dates are "YYYY-MM-DD". */
export function ageOn(birthDate: string, today: string): number {
  const years = Number(today.slice(0, 4)) - Number(birthDate.slice(0, 4));
  return today.slice(5) < birthDate.slice(5) ? years - 1 : years;
}
