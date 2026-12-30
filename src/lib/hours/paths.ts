/* Addresses of the hours screens, on their own so the shell does not load the form rules. */

export const ACADEMY_HOURS_PATH = "/admin/horarios/academia";
export const coachHoursPath = (coachId: string) => `/admin/entrenadores/${coachId}/horario`;
/** The same hours as the coach reads them, inside her agenda so that section stays current. */
export const COACH_HOURS_PATH = "/entrenador/agenda/horas";
