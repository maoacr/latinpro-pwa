import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import { callerIsActiveAdmin, disciplinesAreActive } from "@/lib/athletes/create-athlete";
import { UUID } from "@/lib/athletes/schema";
import type { Database } from "@/lib/supabase/database.types";
import type { Modality } from "@/lib/training/scope";

import type { PackageInput } from "./packages-schema";

/*
 * Package catalog (S12; ADR-0009, ADR-0036), read and written with the signed-in
 * admin's client: RLS lets an active admin read and write every package, and the
 * `packages_audit` trigger records the change, so there is no manual audit row here.
 *
 * Reads keep the catalog order the admin expects: discipline, then modality, then
 * level, then size.
 */

type Client = SupabaseClient<Database>;

export type PackageListItem = {
  id: string;
  name: string;
  discipline: string;
  hasLevels: boolean;
  modality: Modality;
  level: number | null;
  classesPerMonth: number;
  priceCop: number;
  active: boolean;
};

export type PackageDetail = PackageListItem & { disciplineId: string };

const COLUMNS =
  "id, name, discipline_id, modality, level, classes_per_month, price_cop, active, disciplines(name, has_levels)";

type Row = {
  id: string;
  name: string;
  discipline_id: string;
  modality: Modality;
  level: number | null;
  classes_per_month: number;
  price_cop: number;
  active: boolean;
  disciplines: { name: string; has_levels: boolean } | null;
};

function toDetail(row: Row): PackageDetail {
  return {
    id: row.id,
    name: row.name,
    disciplineId: row.discipline_id,
    discipline: row.disciplines?.name ?? "",
    hasLevels: row.disciplines?.has_levels ?? true,
    modality: row.modality,
    level: row.level,
    classesPerMonth: row.classes_per_month,
    priceCop: row.price_cop,
    active: row.active,
  };
}

export async function listPackages(client: Client): Promise<PackageListItem[]> {
  const { data, error } = await client
    .from("packages")
    .select(COLUMNS)
    .order("modality", { ascending: true })
    .order("level", { ascending: true, nullsFirst: true })
    .order("classes_per_month", { ascending: true });
  if (error) throw new Error(`packages: ${error.message}`);

  // The discipline name lives in the embedded row, so it is ordered here.
  return (data as unknown as Row[]).map(toDetail).sort((a, b) => a.discipline.localeCompare(b.discipline));
}

export async function getPackage(client: Client, id: string): Promise<PackageDetail | null> {
  // An id that is not a uuid is a wrong address, not a database error (same as the
  // athlete profile): the screen shows the designed 404.
  if (!UUID.test(id)) return null;

  const { data, error } = await client.from("packages").select(COLUMNS).eq("id", id).maybeSingle();
  if (error) throw new Error(`packages: ${error.message}`);
  return data ? toDetail(data as unknown as Row) : null;
}

export type SavePackageResult =
  | { status: "saved"; id: string }
  | { status: "duplicate" }
  | { status: "discipline-inactive" }
  | { status: "not-found" }
  | { status: "error" };

type DbError = { code?: string; message: string };

const ACTIVE_CATALOG_UNIQUE = "packages_active_catalog_unique";

function isCatalogDuplicate(error: DbError): boolean {
  return error.code === "23505" && error.message.includes(ACTIVE_CATALOG_UNIQUE);
}

/**
 * Creates a package, or updates `id` when given (S12). The catalog duplicate is
 * reported as a result instead of an error: it is the designed "Ya existe un paquete…"
 * message of the form, not a failure. The database decides it, so two admins saving at
 * the same time cannot both win.
 */
export async function savePackage(
  client: Client,
  { id, input }: { id?: string; input: PackageInput },
): Promise<SavePackageResult> {
  if (!(await callerIsActiveAdmin(client))) {
    console.error("savePackage: the caller is not an active admin");
    return { status: "error" };
  }

  try {
    if (!(await disciplinesAreActive(client, [input.disciplineId]))) {
      return { status: "discipline-inactive" };
    }
  } catch (error) {
    console.error(`savePackage: disciplines: ${String(error)}`);
    return { status: "error" };
  }

  const row = {
    discipline_id: input.disciplineId,
    modality: input.modality,
    level: input.level,
    name: input.name,
    classes_per_month: input.classesPerMonth,
    price_cop: input.priceCop,
    active: input.active,
  };

  const query = id
    ? client.from("packages").update(row).eq("id", id)
    : client.from("packages").insert(row);
  const { data, error } = await query.select("id").maybeSingle();

  if (error) {
    if (isCatalogDuplicate(error)) return { status: "duplicate" };
    console.error(`savePackage: packages [${error.code ?? "?"}]: ${error.message}`);
    return { status: "error" };
  }
  if (!data) return { status: "not-found" };
  return { status: "saved", id: data.id };
}
