/* Addresses of the personalized classes, on their own so the shell does not load the rest. */

type Area = { list: string; book: string; detail: (id: string) => string; move: (id: string) => string };

const area = (list: string): Area => ({
  list,
  book: `${list}/agendar`,
  detail: (id) => `${list}/${id}`,
  move: (id) => `${list}/${id}/mover`,
});

export const ADMIN_PERSONALIZED = area("/admin/personalizados");
/** Inside "Mis clases", so that section stays current. */
export const ATHLETE_PERSONALIZED = area("/deportista/clases/personalizadas");

/** The classes of a coach open from her agenda. */
export const COACH_PERSONALIZED = "/entrenador/agenda/personalizadas";
export const coachClassPath = (id: string) => `${COACH_PERSONALIZED}/${id}`;

export const ATHLETE_PARAM = "deportista";
export const bookForHref = (athleteId: string) => `${ADMIN_PERSONALIZED.book}?${ATHLETE_PARAM}=${athleteId}`;
