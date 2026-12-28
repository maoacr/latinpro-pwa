/**
 * Pure parts of `scripts/bootstrap-admin.ts`: argument parsing and validation,
 * masking, and the profiles row. No I/O here, so it is unit-tested
 * (`scripts/bootstrap-admin.test.ts`).
 */
import { z } from "zod";
import { normalizeNamePart } from "../src/lib/auth/username";

export type BootstrapArgs = {
  firstName: string;
  firstSurname: string;
  secondSurname: string | undefined;
  docType: "CC" | "TI";
  docNumber: string;
  dryRun: boolean;
};

export type ParseResult =
  | { ok: true; value: BootstrapArgs }
  | { ok: false; errors: string[] };

export const USAGE =
  "Uso: pnpm admin:bootstrap -- --first-name <nombre> --first-surname <apellido> " +
  "[--second-surname <apellido>] --doc-type CC|TI --doc-number <número> [--dry-run]";

const VALUE_OPTIONS = {
  "--first-name": "firstName",
  "--first-surname": "firstSurname",
  "--second-surname": "secondSurname",
  "--doc-type": "docType",
  "--doc-number": "docNumber",
} as const;

type ValueOption = keyof typeof VALUE_OPTIONS;

function isValueOption(name: string): name is ValueOption {
  return Object.hasOwn(VALUE_OPTIONS, name);
}

function requiredName(option: string, label: string) {
  return z
    .string({ error: `Falta ${option} (${label}).` })
    .trim()
    .refine((value) => normalizeNamePart(value) !== "", {
      error: `${option} debe contener al menos una letra.`,
    });
}

const argsSchema = z.object({
  firstName: requiredName("--first-name", "primer nombre"),
  firstSurname: requiredName("--first-surname", "primer apellido"),
  secondSurname: z
    .string()
    .trim()
    .optional()
    .transform((value) => (value ? value : undefined)),
  docType: z.enum(["CC", "TI"], {
    error: (issue) =>
      issue.input === undefined
        ? "Falta --doc-type (CC o TI)."
        : "--doc-type debe ser CC o TI.",
  }),
  // Digits only; at least 6 because it is the password (ADR-0007) and Supabase Auth
  // rejects shorter passwords (supabase/config.jsonc minimum_password_length).
  docNumber: z
    .string({ error: "Falta --doc-number (número de documento)." })
    .trim()
    .regex(/^\d{6,15}$/, {
      error: "--doc-number debe tener solo dígitos, entre 6 y 15.",
    }),
  dryRun: z.boolean(),
});

/** Parses and validates the command-line arguments (errors in Spanish). */
export function parseBootstrapArgs(argv: readonly string[]): ParseResult {
  const raw: Record<string, unknown> = { dryRun: false };

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    // pnpm forwards the `--` separator to the script.
    if (token === "--") continue;

    if (!token.startsWith("--")) {
      return { ok: false, errors: [`Argumento inesperado: ${token}.`] };
    }

    const eq = token.indexOf("=");
    const name = eq === -1 ? token : token.slice(0, eq);
    const inline = eq === -1 ? undefined : token.slice(eq + 1);

    if (name === "--dry-run") {
      if (inline !== undefined) {
        return { ok: false, errors: ["La opción --dry-run no recibe valor."] };
      }
      raw.dryRun = true;
      continue;
    }

    if (!isValueOption(name)) {
      return { ok: false, errors: [`Opción desconocida: ${name}.`] };
    }

    let value = inline;
    if (value === undefined) {
      const next = argv[i + 1];
      if (next === undefined || next.startsWith("--")) {
        return { ok: false, errors: [`La opción ${name} necesita un valor.`] };
      }
      value = next;
      i += 1;
    }
    raw[VALUE_OPTIONS[name]] = value;
  }

  const result = argsSchema.safeParse(raw);
  if (result.success) return { ok: true, value: result.data };
  return {
    ok: false,
    errors: [...new Set(result.error.issues.map((issue) => issue.message))],
  };
}

/** Masks a document number, keeping only its last 3 digits visible. */
export function maskDocNumber(docNumber: string): string {
  if (docNumber.length <= 3) return "*".repeat(docNumber.length);
  return "*".repeat(docNumber.length - 3) + docNumber.slice(-3);
}

/** Hostname of the Supabase URL; the only part of the environment that is printed. */
export function environmentHost(url: string): string {
  return new URL(url).hostname;
}

/** The `profiles` row of the first admin: adult and active (ADR-0021, ADR-0036). */
export function buildAdminProfile(
  userId: string,
  username: string,
  args: BootstrapArgs,
) {
  return {
    id: userId,
    role: "admin" as const,
    username,
    first_name: args.firstName,
    first_surname: args.firstSurname,
    second_surname: args.secondSurname ?? null,
    doc_type: args.docType,
    doc_number: args.docNumber,
    is_minor: false,
  };
}
