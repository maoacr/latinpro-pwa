/*
 * ID document types (ADR-0036, log L46 and L83): the only list of the app, in the order
 * of the pickers. Only an athlete can have a "Registro civil", the document of a child
 * until she gets her "Tarjeta de identidad"; coaches and guardians are adults. The
 * database enforces the same rule.
 */

/** Types of an athlete: every type. */
export const DOC_TYPES = ["CC", "TI", "RC"] as const;
export type DocType = (typeof DOC_TYPES)[number];

/** Types of a coach or a guardian. */
export const ADULT_DOC_TYPES = ["CC", "TI"] as const satisfies readonly DocType[];
export type AdultDocType = (typeof ADULT_DOC_TYPES)[number];

export const DOC_TYPE_NAME: Record<DocType, string> = {
  CC: "Cédula de ciudadanía",
  TI: "Tarjeta de identidad",
  RC: "Registro civil",
};

/** Text of the option in a picker: "TI · Tarjeta de identidad". */
export function docTypeLabel(type: DocType): string {
  return `${type} · ${DOC_TYPE_NAME[type]}`;
}
