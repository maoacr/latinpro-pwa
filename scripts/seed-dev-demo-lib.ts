/*
 * Pure parts of scripts/seed-dev-demo.ts: arguments, the target guard and the demo data.
 * The guard keeps the seed away from production: a remote target needs
 * `--project-ref <ref>` and the configured URL must be that project; a local Supabase
 * (127.0.0.1 / localhost) needs nothing.
 */

export type SeedArgs = { projectRef: string | null; dryRun: boolean };

export function parseSeedArgs(argv: readonly string[]): SeedArgs {
  const args: SeedArgs = { projectRef: null, dryRun: false };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--dry-run") args.dryRun = true;
    else if (arg === "--project-ref") {
      const value = argv[index + 1];
      if (!value || value.startsWith("--")) throw new Error("--project-ref necesita un valor.");
      args.projectRef = value;
      index += 1;
    } else if (arg !== "--") throw new Error(`Argumento desconocido: ${arg}`);
  }
  return args;
}

/** Why the seed must not run against `url`, or null when it may. */
export function targetError(url: string, projectRef: string | null): string | null {
  const host = new URL(url).hostname;
  if (host === "127.0.0.1" || host === "localhost") return null;
  if (!projectRef) return "Indica --project-ref con la referencia del proyecto de desarrollo.";
  if (host !== `${projectRef}.supabase.co`) return `La URL configurada (${host}) no es el proyecto ${projectRef}.`;
  return null;
}

/** "pending": charge of this month without receipt (shown as Vencido after the due day). */
export type DemoScenario = "to_confirm" | "pending";

export type DemoAthlete = {
  username: string;
  firstName: string;
  firstSurname: string;
  /** Password = document number (ADR-0007). */
  docNumber: string;
  modality: "competitive" | "recreational";
  level: number | null;
  scenario: DemoScenario;
};

/** Packages of the demo, matched by name so a second run reuses them. */
export const DEMO_PACKAGES = [
  { name: "Demo · Nivel 1 · 8 clases", modality: "competitive", level: 1, classes: 8, priceCop: 150000 },
  { name: "Demo · Recreativo · 8 clases", modality: "recreational", level: null, classes: 8, priceCop: 120000 },
] as const;

export const DEMO_ATHLETES: readonly DemoAthlete[] = [
  {
    username: "demosofia",
    firstName: "Sofía",
    firstSurname: "Demo",
    docNumber: "9000000001",
    modality: "competitive",
    level: 1,
    scenario: "pending",
  },
  {
    username: "demomateo",
    firstName: "Mateo",
    firstSurname: "Demo",
    docNumber: "9000000002",
    modality: "competitive",
    level: 1,
    scenario: "to_confirm",
  },
  {
    username: "demovalentina",
    firstName: "Valentina",
    firstSurname: "Demo",
    docNumber: "9000000003",
    modality: "recreational",
    level: null,
    scenario: "pending",
  },
];
