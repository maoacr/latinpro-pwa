/* Addresses of the coach's "Deportistas", on their own so the shell does not load the rest. */

export const COACH_ATHLETES_PATH = "/entrenador/deportistas";

export const TAB_PARAM = "tab";
/** "Resumen" and "Asistencia" of the artboard. No "Pagos": a coach never sees them (ADR-0036). */
export const COACH_ATHLETE_TABS = [
  { value: "resumen", label: "Resumen" },
  { value: "asistencia", label: "Asistencia" },
] as const;
export type CoachAthleteTab = (typeof COACH_ATHLETE_TABS)[number]["value"];

/** Tab asked for in the address; "Resumen" when it is missing or not one. */
export function parseCoachAthleteTab(value: string | string[] | undefined): CoachAthleteTab {
  return COACH_ATHLETE_TABS.find((tab) => tab.value === value)?.value ?? "resumen";
}

export function coachAthletePath(id: string, tab: CoachAthleteTab = "resumen"): string {
  const base = `${COACH_ATHLETES_PATH}/${id}`;
  return tab === "resumen" ? base : `${base}?${TAB_PARAM}=${tab}`;
}
