/**
 * Demo data for a DEVELOPMENT Supabase project (latin-dev or local), so the payment
 * screens have something to show: two demo packages and three demo athletes with a plan
 * this month, their charge, and one receipt already sent ("Por confirmar").
 *
 *   pnpm seed:dev-demo -- --project-ref <latin-dev ref> [--dry-run]
 *
 * - Env: loaded like Next.js does (`.env*` via @next/env); shell variables win.
 * - Guard: a remote target needs --project-ref and the configured URL must be that
 *   project (never run it with the production URL); a local Supabase needs nothing.
 * - Idempotent: packages are matched by catalog slot (discipline, modality, level, size:
 *   one active package each) and athletes by username; existing ones are reused, never
 *   changed.
 * - Charges come from public.create_monthly_charges (the day-1 job) for this month: any
 *   other athlete of the project with a plan in force and no charge yet also gets hers.
 * - Passwords are the document numbers (ADR-0007); keys are never printed.
 */
import { createRequire } from "node:module";
import path from "node:path";
import { type SupabaseClient, createClient } from "@supabase/supabase-js";

import { getPublicEnv, getServerEnv } from "../src/lib/env";
import { internalEmailFor } from "../src/lib/auth/username";
import { bogotaMonth } from "../src/lib/payments/month";
import { DEMO_ATHLETES, DEMO_PACKAGES, type DemoAthlete, parseSeedArgs, targetError } from "./seed-dev-demo-lib";

function fail(message: string): never {
  console.error(`Error: ${message}`);
  process.exit(1);
}

function loadEnv(root: string) {
  const require = createRequire(path.join(root, "package.json"));
  const nextEnvPath = require.resolve("@next/env", { paths: [require.resolve("next")] });
  const { loadEnvConfig } = require(nextEnvPath) as {
    loadEnvConfig: (dir: string, dev?: boolean, log?: { info: () => void; error: (...a: unknown[]) => void }) => unknown;
  };
  loadEnvConfig(root, true, { info: () => {}, error: console.error });
}

const auth = { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false };

async function packageIds(client: SupabaseClient): Promise<Map<string, string>> {
  const discipline = await client.from("disciplines").select("id").eq("name", "Gimnasia artística").single();
  if (discipline.error) fail(`disciplines: ${discipline.error.code}`);
  const ids = new Map<string, string>();
  for (const pkg of DEMO_PACKAGES) {
    // One active package per discipline, modality, level and size (packages_active_catalog_unique):
    // reuse the one that already holds this slot, whatever its name.
    let slot = client
      .from("packages")
      .select("id, name")
      .eq("discipline_id", discipline.data.id)
      .eq("modality", pkg.modality)
      .eq("classes_per_month", pkg.classes)
      .eq("active", true);
    slot = pkg.level === null ? slot.is("level", null) : slot.eq("level", pkg.level);
    const found = await slot.maybeSingle();
    if (found.error) fail(`packages: ${found.error.code}`);
    if (found.data) {
      ids.set(pkg.name, found.data.id);
      if (found.data.name !== pkg.name) console.log(`  Paquete existente reutilizado: ${found.data.name}`);
      continue;
    }
    const created = await client
      .from("packages")
      .insert({
        discipline_id: discipline.data.id,
        modality: pkg.modality,
        level: pkg.level,
        name: pkg.name,
        classes_per_month: pkg.classes,
        price_cop: pkg.priceCop,
      })
      .select("id")
      .single();
    if (created.error) fail(`packages: ${created.error.code}`);
    ids.set(pkg.name, created.data.id);
    console.log(`  Paquete creado: ${pkg.name}`);
  }
  return ids;
}

async function latestLegalDocuments(client: SupabaseClient, kinds: readonly string[]): Promise<string[]> {
  const { data, error } = await client
    .from("legal_documents")
    .select("id, kind, version")
    .in("kind", kinds)
    .not("published_at", "is", null)
    .order("version", { ascending: false });
  if (error) fail(`legal_documents: ${error.code}`);
  const latest = new Map<string, string>();
  for (const row of data ?? []) if (!latest.has(row.kind)) latest.set(row.kind, row.id);
  return [...latest.values()];
}

/** Creates the athlete (account, profile, onboarding, enrollment, plan) or returns her id. */
async function ensureAthlete(
  client: SupabaseClient,
  athlete: DemoAthlete,
  packageId: string,
  month: string,
): Promise<{ id: string; created: boolean }> {
  const existing = await client.from("profiles").select("id").eq("username", athlete.username).maybeSingle();
  if (existing.error) fail(`profiles: ${existing.error.code}`);
  if (existing.data) return { id: existing.data.id, created: false };

  const user = await client.auth.admin.createUser({
    email: internalEmailFor(athlete.username),
    password: athlete.docNumber,
    email_confirm: true,
  });
  if (user.error || !user.data.user) fail(`createUser ${athlete.username}: ${user.error?.code ?? "sin usuario"}`);
  const id = user.data.user.id;

  const steps = [
    client.from("profiles").insert({
      id,
      role: "athlete",
      username: athlete.username,
      first_name: athlete.firstName,
      first_surname: athlete.firstSurname,
      doc_type: "CC",
      doc_number: athlete.docNumber,
      is_minor: false,
    }),
  ];
  for (const step of steps) {
    const { error } = await step;
    if (error) {
      await client.auth.admin.deleteUser(id);
      fail(`profiles ${athlete.username}: ${error.code}`);
    }
  }
  const documents = await latestLegalDocuments(client, ["terms", "data_policy"]);
  const [imageDocument] = await latestLegalDocuments(client, ["image_use_adult"]);
  const writes = [
    await client.from("consents").insert(documents.map((document) => ({ profile_id: id, legal_document_id: document }))),
    await client
      .from("image_authorizations")
      .insert({ profile_id: id, legal_document_id: imageDocument, authorized: false }),
    await client.from("personal_data").insert({
      profile_id: id,
      birth_date: "2000-01-01",
      address: "Calle Demo",
      neighborhood: "Centro",
      city: "Fusagasugá",
      emergency_name: "Contacto Demo",
      emergency_phone: "3000000000",
      completed_at: new Date().toISOString(),
    }),
  ];
  const discipline = await client.from("disciplines").select("id").eq("name", "Gimnasia artística").single();
  writes.push(
    await client.from("enrollments").insert({
      athlete_id: id,
      discipline_id: discipline.data?.id,
      modality: athlete.modality,
      level: athlete.level,
    }),
    await client
      .from("plan_selections")
      .insert({ athlete_id: id, package_id: packageId, personalized_qty: 0, effective_month: month }),
  );
  for (const { error } of writes) if (error) fail(`${athlete.username}: ${error.code}`);
  return { id, created: true };
}

/** The athlete uploads a PDF receipt and submits it, as the app does. */
async function sendReceipt(url: string, anonKey: string, athlete: DemoAthlete, athleteId: string, month: string) {
  const client = createClient(url, anonKey, { auth });
  const signedIn = await client.auth.signInWithPassword({
    email: internalEmailFor(athlete.username),
    password: athlete.docNumber,
  });
  if (signedIn.error) fail(`sign-in ${athlete.username}: ${signedIn.error.code}`);
  const payment = await client.from("payments").select("id, status").eq("athlete_id", athleteId).maybeSingle();
  if (payment.error || !payment.data) fail(`payments ${athlete.username}: ${payment.error?.code ?? "sin cobro"}`);
  if (payment.data.status !== "pending") return;
  const objectPath = `${athleteId}/${month.slice(0, 7)}-demo.pdf`;
  const pdf = new Blob(["%PDF-1.4\n% Comprobante de demostración\n%%EOF\n"], { type: "application/pdf" });
  const upload = await client.storage.from("receipts").upload(objectPath, pdf, { contentType: "application/pdf" });
  if (upload.error) fail(`receipts ${athlete.username}: ${upload.error.name}`);
  const { error } = await client.rpc("submit_payment_receipt", {
    p_payment_id: payment.data.id,
    p_receipt_path: objectPath,
    p_paid_on: null,
    p_transfer_reference: "DEMO-0001",
  });
  if (error) fail(`submit_payment_receipt ${athlete.username}: ${error.code}`);
  await client.auth.signOut();
  console.log(`  Comprobante enviado: ${athlete.username} (Por confirmar)`);
}

async function main() {
  const root = path.resolve(import.meta.dirname, "..");
  let args;
  try {
    args = parseSeedArgs(process.argv.slice(2));
  } catch (error) {
    fail(error instanceof Error ? error.message : String(error));
  }
  loadEnv(root);
  const { NEXT_PUBLIC_SUPABASE_URL: url, NEXT_PUBLIC_SUPABASE_ANON_KEY: anonKey } = getPublicEnv();
  const { SUPABASE_SERVICE_ROLE_KEY: serviceKey } = getServerEnv();
  const guard = targetError(url, args.projectRef);
  if (guard) fail(guard);

  const month = bogotaMonth();
  console.log(`Seed de demostración en ${new URL(url).hostname} para ${month.slice(0, 7)}`);
  if (args.dryRun) {
    for (const athlete of DEMO_ATHLETES) console.log(`  ${athlete.username}: ${athlete.scenario}`);
    console.log("--dry-run: no se escribió nada.");
    return;
  }

  const client = createClient(url, serviceKey, { auth });
  const packages = await packageIds(client);
  const athletes = [];
  for (const athlete of DEMO_ATHLETES) {
    const pkg = DEMO_PACKAGES.find((entry) => entry.modality === athlete.modality);
    const result = await ensureAthlete(client, athlete, packages.get(pkg?.name ?? "") ?? "", month);
    console.log(`  ${result.created ? "Deportista creada" : "Deportista existente"}: ${athlete.username}`);
    athletes.push({ athlete, id: result.id });
  }

  const charges = await client.rpc("create_monthly_charges", { p_period: month });
  if (charges.error) fail(`create_monthly_charges: ${charges.error.code}`);
  console.log(`  Cobros creados este mes: ${charges.data}`);

  for (const { athlete, id } of athletes) {
    if (athlete.scenario === "to_confirm") await sendReceipt(url, anonKey, athlete, id, month);
  }

  console.log("\nUsuarios de demostración (contraseña = número de documento):");
  for (const athlete of DEMO_ATHLETES) console.log(`  ${athlete.username} / ${athlete.docNumber}`);
}

main().catch((error) => fail(error instanceof Error ? error.message : String(error)));
