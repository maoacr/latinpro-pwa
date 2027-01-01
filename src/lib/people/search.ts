/*
 * Search of people by name or username, for the filters of PostgREST. Names keep their accents
 * in the database; usernames never have them (ADR-0006).
 */

/** Lowercase without accents, keeping digits: how usernames are stored. */
function fold(term: string) {
  return term
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/ñ/g, "n");
}

/** One word, as `searchTerms` leaves it, in any of her names or in her username. */
export function personMatches(term: string): string {
  const like = `%${term}%`;
  return [
    `first_name.ilike.${like}`,
    `second_name.ilike.${like}`,
    `first_surname.ilike.${like}`,
    `second_surname.ilike.${like}`,
    `username.ilike.%${fold(term)}%`,
  ].join(",");
}
