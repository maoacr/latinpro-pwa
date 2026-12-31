import type { ConsentKind } from "@/lib/onboarding/consent";

/*
 * "Términos" of the profile (ADR-0021): each version she accepted, when and who did it, and the
 * published ones that are still pending. Only to read: an acceptance is evidence, so nobody
 * writes, changes or deletes it here.
 */

type LegalVersion = { id: string; kind: ConsentKind; version: number; title: string };

export type AcceptedVersion = LegalVersion & {
  /** ISO time of the server. */
  acceptedAt: string;
  /** Who accepted for a minor; null when she accepted for herself. */
  guardian: { name: string; relationship: string | null } | null;
};

export type AcceptanceRow = Omit<LegalVersion, "id"> & {
  /** Null while it is pending. */
  accepted: Pick<AcceptedVersion, "acceptedAt" | "guardian"> | null;
};

const KINDS: readonly ConsentKind[] = ["terms", "data_policy"];

/** Terms first; of each one, the published version and then the previous ones that were accepted. */
export function acceptanceRows(
  published: readonly LegalVersion[],
  accepted: readonly AcceptedVersion[],
): AcceptanceRow[] {
  return KINDS.flatMap((kind) => {
    const current = published.find((document) => document.kind === kind);
    const pending = current && !accepted.some(({ id }) => id === current.id) ? [current] : [];
    return [
      ...pending.map(({ version, title }) => ({ kind, version, title, accepted: null })),
      ...accepted
        .filter((document) => document.kind === kind)
        .sort((a, b) => b.version - a.version || b.acceptedAt.localeCompare(a.acceptedAt))
        .map(({ version, title, acceptedAt, guardian }) => ({ kind, version, title, accepted: { acceptedAt, guardian } })),
    ];
  });
}

const MOMENT = new Intl.DateTimeFormat("es-CO", {
  day: "numeric",
  month: "long",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
  timeZone: "America/Bogota",
});

/** "3 de enero de 2027, 10:32 a. m.", in Bogotá. */
export const formatMoment = (iso: string) => MOMENT.format(new Date(iso));

const VERB: Record<ConsentKind, string> = { terms: "Aceptados", data_policy: "Aceptada" };

/** "Aceptados el 3 de enero de 2027 a las 10:32 a. m. · por el acudiente Carlos Ramírez (Padre)". */
export function acceptanceText(kind: ConsentKind, { acceptedAt, guardian }: NonNullable<AcceptanceRow["accepted"]>): string {
  const who = guardian
    ? `por el acudiente ${guardian.name}${guardian.relationship ? ` (${guardian.relationship})` : ""}`
    : "por la deportista";
  return `${VERB[kind]} el ${formatMoment(acceptedAt)} · ${who}`;
}
