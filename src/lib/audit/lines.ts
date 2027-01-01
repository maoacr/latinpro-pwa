import { type AuditChange, after, before, row } from "./step";
import type { AuditContext, Format } from "./values";

/** One line under a step: "Precio: $120.000 → $130.000", where `from` is the value before. */
export type AuditLine = {
  label: string;
  text: string;
  from?: string;
  /** A long list, folded under the line. */
  more?: string;
};

/** What somebody did, without who: "confirmó un pago", about "Sofía Ramírez". */
export type Sentence = {
  did: string;
  /** Id of the account it is about: nothing is said when it is the one who did it. */
  person?: unknown;
  /** Anything else it is about: a group, a package, several people. */
  about?: string | null;
  lines?: readonly (AuditLine | null)[];
};

/** Words of the rows of one step. */
export type Describer = (changes: readonly AuditChange[], context: AuditContext) => Sentence;

export const line = (label: string, value: string | null): AuditLine | null => (value ? { label, text: value } : null);

const EMPTY = "Sin dato";

/** The value before and after; null when it is the same one. */
export const changeLine = (label: string, old: string | null, next: string | null): AuditLine | null =>
  old === next ? null : { label, from: old ?? EMPTY, text: next ?? EMPTY };

/** A column, how it is called and how its value is written. */
export type FieldSpec = readonly [column: string, label: string, format: Format];

/** The fields that changed in an update, or the values of a row that was created or deleted. */
export function fieldLines(change: AuditChange, fields: readonly FieldSpec[], context: AuditContext) {
  const [old, next] = [before(change), after(change)];
  return fields.map(([column, label, format]) =>
    old && next
      ? changeLine(label, format(old[column], context), format(next[column], context))
      : line(label, format(row(change)[column], context)),
  );
}

export const count = (total: number, one: string, many: string) => `${total} ${total === 1 ? one : many}`;

/** People of a list: their names, folded from six on. */
export function peopleLine(label: string, names: readonly string[]): AuditLine | null {
  const all = names.join(", ");
  return names.length > 5 ? { label, text: count(names.length, "deportista", "deportistas"), more: all } : line(label, all);
}
