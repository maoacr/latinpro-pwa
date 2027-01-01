import type { ContactSection } from "@/lib/onboarding/schema";
import { MODALITIES, type Modality, parseLevel } from "@/lib/training/scope";

/*
 * Filters of the admin athlete list (S7, "Admin · … · deportistas"): search by name or
 * username, status (Activas / Inactivas / Retiradas), modality, level and photos. They live in
 * the URL (`q`, `estado`, `modalidad`, `nivel`, `fotos`) so the list renders on the server.
 */

export const ATHLETES_PATH = "/admin/deportistas";
export const NEW_ATHLETE_PATH = "/admin/deportistas/nueva";

/** Tabs of the profile, in the order they are shown. */
export const PROFILE_TAB_VALUES = [
  "datos",
  "salud",
  "plan",
  "pagos",
  "asistencia",
  "personalizados",
  "documentos",
  "terminos",
] as const;
export type ProfileTab = (typeof PROFILE_TAB_VALUES)[number];

/** Tab asked for in the address; "Datos" when it is missing or not one. */
export function parseProfileTab(value: string): ProfileTab {
  return PROFILE_TAB_VALUES.find((tab) => tab === value) ?? "datos";
}

/** `/admin/deportistas/<id>` (Datos) or `?tab=` with any other tab. */
export function athleteProfilePath(id: string, tab: ProfileTab = "datos"): string {
  const base = `${ATHLETES_PATH}/${id}`;
  return tab === "datos" ? base : `${base}?tab=${tab}`;
}

/** Profile sub-screens: correct the ID document, ask for another main guardian, change level, set the group, pass to Inactiva, retire, reactivate. */
export function athleteActionPath(
  id: string,
  action: "documento" | "acudiente" | "nivel" | "grupo" | "inactivar" | "retirar" | "reactivar",
  enrollmentId?: string,
): string {
  const base = `${ATHLETES_PATH}/${id}/${action}`;
  return enrollmentId ? `${base}?inscripcion=${enrollmentId}` : base;
}

/** "Corregir datos" of one section: contact, guardians or emergency contact. */
export const athleteCorrectionPath = (id: string, section: ContactSection) =>
  `${ATHLETES_PATH}/${id}/corregir/${section}`;

export const STATUSES = ["active", "inactive", "retired"] as const;
export type AthleteStatus = (typeof STATUSES)[number];

export const STATUS_FILTER_LABEL: Record<AthleteStatus, string> = {
  active: "Activas",
  inactive: "Inactivas",
  retired: "Retiradas",
};

export type AthleteFilters = {
  q: string;
  status: AthleteStatus;
  modality: Modality | null;
  level: number | null;
  /** With or without permission to publish her photos and videos (ADR-0040); null for all. */
  photos: PhotoFilter | null;
};

export const PHOTO_FILTERS = ["si", "no"] as const;
export type PhotoFilter = (typeof PHOTO_FILTERS)[number];

type SearchParams = Record<string, string | string[] | undefined>;

const MAX_QUERY = 64;

function first(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

export function parseAthleteFilters(params: SearchParams): AthleteFilters {
  const status = first(params.estado);
  const modality = first(params.modalidad);
  const photos = first(params.fotos);
  return {
    q: first(params.q).trim().slice(0, MAX_QUERY),
    status: (STATUSES as readonly string[]).includes(status) ? (status as AthleteStatus) : "active",
    modality: (MODALITIES as readonly string[]).includes(modality) ? (modality as Modality) : null,
    level: parseLevel(first(params.nivel)),
    photos: PHOTO_FILTERS.find((filter) => filter === photos) ?? null,
  };
}

/**
 * Search words safe to embed in a PostgREST filter: letters and digits only, so
 * commas, parentheses, wildcards and quotes can never change the query.
 */
export function searchTerms(q: string): string[] {
  return q
    .split(/\s+/)
    .map((word) => word.replace(/[^\p{L}\p{N}]/gu, ""))
    .filter(Boolean);
}

/** URL of the list with some filters changed; defaults are left out. */
export function athleteFiltersHref(
  current: AthleteFilters,
  change: Partial<AthleteFilters>,
): string {
  const next = { ...current, ...change };
  const params = new URLSearchParams();
  if (next.q) params.set("q", next.q);
  if (next.status !== "active") params.set("estado", next.status);
  if (next.modality) params.set("modalidad", next.modality);
  if (next.level !== null) params.set("nivel", String(next.level));
  if (next.photos) params.set("fotos", next.photos);
  const query = params.toString();
  return query ? `${ATHLETES_PATH}?${query}` : ATHLETES_PATH;
}
