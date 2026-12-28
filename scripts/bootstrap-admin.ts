/**
 * Creates the first admin of an environment (latin-dev, then latin-prod). Run once per
 * environment; it refuses to run if an admin already exists.
 *
 *   pnpm admin:bootstrap -- --first-name Ana --first-surname Prueba \
 *     [--second-surname Gómez] --doc-type CC --doc-number 123456789 [--dry-run]
 *
 * - Env: loaded like Next.js does (`.env*` files via @next/env); variables already set
 *   in the shell win. Validated with src/lib/env.ts.
 * - Uses the service role key (ADR-0015). It does not import src/lib/supabase/admin.ts
 *   because that module imports `server-only`, which only works inside Next.js.
 * - Password = document number (ADR-0007); it is never printed, nor the keys; the
 *   document number is printed masked.
 * - `--dry-run` reads env files only: it makes no network call and writes nothing.
 */
import { createRequire } from "node:module";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import { getPublicEnv, getServerEnv } from "../src/lib/env";
import { generateUsername, internalEmailFor } from "../src/lib/auth/username";
import {
  USAGE,
  buildAdminProfile,
  environmentHost,
  maskDocNumber,
  parseBootstrapArgs,
  type BootstrapArgs,
} from "./bootstrap-admin-lib";

function fail(message: string): never {
  console.error(`Error: ${message}`);
  process.exit(1);
}

/** Loads `.env*` files with Next.js' own loader (@next/env, resolved through `next`). */
function loadEnv(root: string) {
  const require = createRequire(path.join(root, "package.json"));
  const nextEnvPath = require.resolve("@next/env", {
    paths: [require.resolve("next")],
  });
  const { loadEnvConfig } = require(nextEnvPath) as {
    loadEnvConfig: (
      dir: string,
      dev?: boolean,
      log?: { info: (...args: unknown[]) => void; error: (...args: unknown[]) => void },
    ) => unknown;
  };
  loadEnvConfig(root, process.env.NODE_ENV !== "production", {
    info: () => {},
    error: console.error,
  });
}

function printSummary(host: string, username: string, args: BootstrapArgs) {
  console.log(`  Entorno:   ${host}`);
  console.log(`  Usuario:   ${username}`);
  console.log(`  Documento: ${args.docType} ${maskDocNumber(args.docNumber)}`);
  console.log("  Recuerda: la contraseña es el número de documento.");
}

async function dryRun(args: BootstrapArgs) {
  let host = "(sin configurar)";
  try {
    host = environmentHost(getPublicEnv().NEXT_PUBLIC_SUPABASE_URL);
  } catch (error) {
    console.log(`Aviso: ${(error as Error).message}`);
  }
  let serviceKey = "presente";
  try {
    getServerEnv();
  } catch {
    serviceKey = "FALTA";
  }

  // No database access in dry-run: the username assumes there are no collisions.
  const username = await generateUsername(args, () => false);

  console.log("Simulación (--dry-run): no se contactó a Supabase ni se escribió nada.");
  console.log("Se crearía el primer admin:");
  printSummary(host, username, args);
  console.log(`  Email interno: ${internalEmailFor(username)}`);
  console.log(`  SUPABASE_SERVICE_ROLE_KEY: ${serviceKey}`);
  console.log(
    "  Sin simular: verifica que no exista otro admin y, si el usuario ya existe, " +
      "le agrega letras del segundo apellido o un número (ADR-0006).",
  );
}

async function run(args: BootstrapArgs) {
  let url: string;
  let serviceRoleKey: string;
  try {
    url = getPublicEnv().NEXT_PUBLIC_SUPABASE_URL;
    serviceRoleKey = getServerEnv().SUPABASE_SERVICE_ROLE_KEY;
  } catch (error) {
    fail(`variables de entorno inválidas.\n${(error as Error).message}`);
  }
  const host = environmentHost(url);

  const supabase = createClient(url, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });

  const admins = await supabase
    .from("profiles")
    .select("id", { count: "exact", head: true })
    .eq("role", "admin");
  if (admins.error) {
    fail(
      `no se pudo consultar profiles en ${host} (¿está aplicada la migración?): ${admins.error.message}`,
    );
  }
  if ((admins.count ?? 0) > 0) {
    fail(`ya existe un admin en ${host}. Este script solo crea el primero.`);
  }

  const username = await generateUsername(args, async (candidate) => {
    const { count, error } = await supabase
      .from("profiles")
      .select("id", { count: "exact", head: true })
      .eq("username", candidate);
    if (error) throw new Error(`no se pudo verificar el usuario: ${error.message}`);
    return (count ?? 0) > 0;
  });

  const created = await supabase.auth.admin.createUser({
    email: internalEmailFor(username),
    password: args.docNumber,
    email_confirm: true,
    app_metadata: { role: "admin" },
  });
  if (created.error || !created.data.user) {
    fail(
      `no se pudo crear el usuario de Auth: ${created.error?.message ?? "sin usuario"}`,
    );
  }
  const userId = created.data.user.id;

  const inserted = await supabase
    .from("profiles")
    .insert(buildAdminProfile(userId, username, args));
  if (inserted.error) {
    // No half state: remove the Auth user created above.
    const removed = await supabase.auth.admin.deleteUser(userId);
    if (removed.error) {
      fail(
        `no se pudo crear el perfil (${inserted.error.message}) y tampoco borrar el usuario ` +
          `de Auth ${userId} (${removed.error.message}). Bórralo a mano en el dashboard.`,
      );
    }
    fail(
      `no se pudo crear el perfil: ${inserted.error.message}. Se borró el usuario de Auth creado.`,
    );
  }

  console.log("Primer admin creado:");
  printSummary(host, username, args);
}

async function main() {
  const parsed = parseBootstrapArgs(process.argv.slice(2));
  if (!parsed.ok) {
    fail(`${parsed.errors.join("\n")}\n${USAGE}`);
  }

  loadEnv(process.cwd());

  if (parsed.value.dryRun) await dryRun(parsed.value);
  else await run(parsed.value);
}

main().catch((error: unknown) => {
  fail(error instanceof Error ? error.message : String(error));
});
