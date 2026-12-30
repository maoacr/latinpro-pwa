"use server";

import { revalidatePath } from "next/cache";

import type { SavePackageActionResult } from "@/components/admin/packages/package-form";
import { listActiveDisciplines } from "@/lib/athletes/list";
import { savePackage } from "@/lib/catalog/packages";
import {
  PACKAGES_PATH,
  PACKAGE_MESSAGES,
  type PackageFormValues,
  duplicatePackageMessage,
  packageFieldErrors,
  parsePackageForm,
} from "@/lib/catalog/packages-schema";
import { createClient } from "@/lib/supabase/server";

/*
 * Server action of the admin package screens (S12). The caller is checked inside
 * `savePackage` (active admin), so calling it directly is safe too.
 *
 * The form already validated with the same schema; validating again here is what makes
 * the server the source of truth.
 */

const UNAVAILABLE: SavePackageActionResult = { status: "error" };

type Client = Awaited<ReturnType<typeof createClient>>;

/** The chosen discipline, for the duplicate message. */
async function disciplineLabel(client: Client, id: string): Promise<{ discipline: string; hasLevels: boolean }> {
  const chosen = (await listActiveDisciplines(client)).find((discipline) => discipline.id === id);
  return { discipline: chosen?.name ?? "", hasLevels: chosen?.hasLevels ?? true };
}

/** "Nuevo paquete" and "Editar paquete" (S12). `id` is null when creating one. */
export async function savePackageAction(
  id: string | null,
  values: PackageFormValues,
): Promise<SavePackageActionResult> {
  const parsed = parsePackageForm(values);
  if (!parsed.success) {
    return { status: "invalid", fieldErrors: packageFieldErrors(parsed.error) };
  }

  let client: Client;
  try {
    client = await createClient();
  } catch (error) {
    console.error(`savePackageAction: Supabase is not configured: ${String(error)}`);
    return UNAVAILABLE;
  }

  const result = await savePackage(client, { id: id ?? undefined, input: parsed.data });

  switch (result.status) {
    case "saved":
      revalidatePath(PACKAGES_PATH);
      return { status: "saved" };
    case "duplicate":
      return {
        status: "error",
        message: duplicatePackageMessage({
          classesPerMonth: parsed.data.classesPerMonth,
          modality: parsed.data.modality,
          level: parsed.data.level,
          ...(await disciplineLabel(client, parsed.data.disciplineId)),
        }),
      };
    case "discipline-inactive":
      return {
        status: "invalid",
        fieldErrors: { disciplineId: PACKAGE_MESSAGES.disciplineInactive },
      };
    case "not-found":
      return { status: "error", message: PACKAGE_MESSAGES.notFound };
    default:
      return UNAVAILABLE;
  }
}
