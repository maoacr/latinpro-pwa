import { colombianHolidays } from "./holidays";

/*
 * Why a class does not happen (L79). The admin picks the reason from a list, the same one
 * wherever the academy cancels, and it is saved as the text people read. What is not here was
 * written by hand: it is read inside the app and never on a locked screen (ADR-0039).
 */

/** The only place with the names of the list. */
export const CLASS_REASONS = [
  "Festivo",
  "Mantenimiento del gimnasio",
  "Entrenador no disponible",
  "Evento o competencia",
  "Corte de luz o agua",
  "Clima",
] as const;

/** Lets the admin add a detail, which takes its place. */
export const OTHER_REASON = "Otro motivo";

/** Closing a holiday with one tap says which one. */
export const holidayReason = (name: string) => `Festivo: ${name}`;

/** Of the personalized classes a closure takes away; the database puts it before the reason. */
const CLOSURE_PREFIX = "La academia cierra: ";

/** What the database writes when another change takes a personalized class away. */
const AUTOMATIC_REASONS = [
  "Cambió el horario",
  "Cambió el horario de la academia",
  "Cambió el horario del entrenador",
  "El entrenador no puede a esa hora",
  "El entrenador ya no está disponible",
  "A esa hora hay una clase de grupo",
  "A esa hora se repone una clase de grupo",
];

/** The names do not depend on the year. */
const HOLIDAY_REASONS = colombianHolidays(2027).map(({ name }) => holidayReason(name));

const PREDEFINED: ReadonlySet<string> = new Set([
  ...CLASS_REASONS,
  OTHER_REASON,
  ...HOLIDAY_REASONS,
  ...AUTOMATIC_REASONS,
]);

/** Whether nobody wrote it by hand, so it cannot name a person or tell something private. */
export const isPredefinedReason = (reason: string) => PREDEFINED.has(reason.replace(CLOSURE_PREFIX, ""));
