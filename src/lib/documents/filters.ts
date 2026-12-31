import { searchTerms } from "@/lib/athletes/filters";

import type { Audience } from "./document";
import { ADMIN_DOCUMENTS_PATH } from "./paths";

/*
 * Filters of "Documentos" of the admin (brief 6.8): of the athletes or of the coaches, by words, in
 * the name of the document or of the person, and by date. They live in the address, so the list renders on the server.
 */

export const PERIODS = [
  { value: null, label: "Todos" },
  { value: 7, label: "Últimos 7 días" },
  { value: 30, label: "Últimos 30 días" },
] as const;
export type Period = (typeof PERIODS)[number]["value"];

export const PAGE_SIZE = 50;
const MAX_SHOWN = 950;
const MAX_QUERY = 64;

export type DocumentFilters = { audience: Audience; q: string; days: Period; shown: number };

type SearchParams = Record<string, string | string[] | undefined>;
const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? "";

export function parseDocumentFilters(params: SearchParams): DocumentFilters {
  const pages = Math.ceil(Number(first(params.ver)) / PAGE_SIZE);
  return {
    audience: first(params.de) === "entrenadores" ? "coach" : "athlete",
    q: first(params.q).trim().slice(0, MAX_QUERY),
    days: PERIODS.find(({ value }) => value !== null && String(value) === first(params.dias))?.value ?? null,
    shown: pages >= 1 ? Math.min(pages * PAGE_SIZE, MAX_SHOWN) : PAGE_SIZE,
  };
}

export const documentWords = ({ q }: DocumentFilters) => searchTerms(q);

export function documentFiltersHref(current: DocumentFilters, change: Partial<DocumentFilters>): string {
  const next = { ...current, ...change };
  const params = new URLSearchParams();
  if (next.audience === "coach") params.set("de", "entrenadores");
  if (next.q) params.set("q", next.q);
  if (next.days !== null) params.set("dias", String(next.days));
  if (next.shown > PAGE_SIZE) params.set("ver", String(next.shown));
  const query = params.toString();
  return query ? `${ADMIN_DOCUMENTS_PATH}?${query}` : ADMIN_DOCUMENTS_PATH;
}
