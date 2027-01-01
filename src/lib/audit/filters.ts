import { isDate } from "@/lib/attendance/dates";

/*
 * Filters of "Auditoría" (ADR-0036, L99). They live in the address (`seccion`, `q`, `desde`,
 * `hasta`, `pagina`), so the list renders on the server and a search can be kept or sent.
 */

export const AUDIT_PATH = "/admin/configuracion/auditoria";

/** Sections of the log, with the names of the menu: the three of the artboard come first. */
export const AUDIT_AREAS = [
  { value: "payments", param: "pagos", label: "Pagos" },
  { value: "athletes", param: "deportistas", label: "Deportistas" },
  { value: "attendance", param: "asistencia", label: "Asistencia" },
  { value: "schedules", param: "horarios", label: "Horarios" },
  { value: "coaches", param: "entrenadores", label: "Entrenadores" },
  { value: "packages", param: "paquetes", label: "Paquetes" },
  { value: "personalized", param: "personalizados", label: "Personalizados" },
  { value: "documents", param: "documentos", label: "Documentos" },
  { value: "settings", param: "configuracion", label: "Configuración" },
] as const;

export type AuditArea = (typeof AUDIT_AREAS)[number]["value"];

export type AuditFilters = {
  area: AuditArea | null;
  /** Name or username of who did it, or of whom it is about. */
  q: string;
  /** Days of Bogotá, both included; "" for no limit. */
  from: string;
  to: string;
  page: number;
};

export const MAX_QUERY = 64;
const MAX_PAGE = 1000;

type Params = Record<string, string | string[] | undefined>;

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? "";
const day = (value: string) => (isDate(value) ? value : "");

export function parseAuditFilters(params: Params): AuditFilters {
  const area = first(params.seccion);
  const page = Number(first(params.pagina));
  const [from, to] = [day(first(params.desde)), day(first(params.hasta))];
  // Written the other way round, they still mean the same days.
  const swapped = Boolean(from && to && from > to);
  return {
    area: AUDIT_AREAS.find(({ param }) => param === area)?.value ?? null,
    q: first(params.q).trim().slice(0, MAX_QUERY),
    from: swapped ? to : from,
    to: swapped ? from : to,
    page: Number.isInteger(page) && page >= 1 && page <= MAX_PAGE ? page : 1,
  };
}

export const areaParam = (area: AuditArea | null) => AUDIT_AREAS.find(({ value }) => value === area)?.param;

/** Address with some filters changed; any change but the page goes back to the first one. */
export function auditHref(current: AuditFilters, change: Partial<AuditFilters>): string {
  const next = { ...current, page: 1, ...change };
  const params = new URLSearchParams();
  const area = areaParam(next.area);
  if (area) params.set("seccion", area);
  if (next.q) params.set("q", next.q);
  if (next.from) params.set("desde", next.from);
  if (next.to) params.set("hasta", next.to);
  if (next.page > 1) params.set("pagina", String(next.page));
  return params.size ? `${AUDIT_PATH}?${params}` : AUDIT_PATH;
}

export const isFiltered = ({ area, q, from, to }: AuditFilters) => Boolean(area || q || from || to);
