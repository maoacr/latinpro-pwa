"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";

import type { AccountResult } from "@/lib/accounts/account-schema";
import { saveSection, saveStaff } from "@/lib/accounts/edit-account";
import type { AccountClients } from "@/lib/accounts/provision-account";
import { anySession } from "@/lib/auth/role-session";
import { clientIpFrom } from "@/lib/auth/client-ip";
import { saveImageAnswer } from "@/lib/image-use/save";
import type { Seen } from "@/lib/onboarding/contact-data";
import { isDataStep } from "@/lib/onboarding/schema";
import { PHOTO_FIELD, type PhotoResult } from "@/lib/photos/photo";
import { removeProfilePhoto, saveProfilePhoto } from "@/lib/photos/store";
import { createAdminClient } from "@/lib/supabase/admin";

/*
 * Changes of "Mi cuenta" for the three roles (ADR-0035). The account is always the one that is
 * signed in: no id comes from the browser, and the database checks it again. Logs never carry
 * personal data: only the table and the error code.
 */

type Session = NonNullable<Awaited<ReturnType<typeof anySession>>>;

async function change(context: string, run: (session: Session) => Promise<AccountResult>): Promise<AccountResult> {
  try {
    const session = await anySession();
    if (!session) return { status: "error" };
    const result = await run(session);
    // Her name is in the menu of every screen, and other screens show this data.
    if (result.status === "saved") revalidatePath("/", "layout");
    return result;
  } catch (error) {
    console.error(`${context}: ${error instanceof Error ? error.message : "unknown error"}`);
    return { status: "error" };
  }
}

/** One section of the data of an athlete, and how it was when its form opened. */
export async function saveSectionAction(section: unknown, values: unknown, seen: Seen): Promise<AccountResult> {
  if (!isDataStep(section)) return { status: "error" };
  return change(`saveSection ${section}`, async ({ supabase, userId, role }) =>
    role === "athlete" ? saveSection(supabase, userId, section, values, seen ?? null) : { status: "error" },
  );
}

/** Names and phone of a coach or an admin. */
export async function saveStaffAction(values: unknown): Promise<AccountResult> {
  return change("saveStaff", async ({ supabase, userId, role }) =>
    role === "athlete" ? { status: "error" } : saveStaff(supabase, userId, role, values),
  );
}

/** Gives, changes or withdraws the permission of photos and videos of an athlete (ADR-0040). */
export async function saveImageUseAction(values: unknown): Promise<AccountResult> {
  return change("saveImageUse", async ({ supabase, userId, role }) => {
    if (role !== "athlete") return { status: "error" };
    const requestHeaders = await headers();
    return saveImageAnswer({ session: supabase, admin: createAdminClient() }, {
      userId,
      ip: clientIpFrom(requestHeaders),
      userAgent: requestHeaders.get("user-agent"),
      values,
    });
  });
}

async function ownPhoto(
  run: (clients: AccountClients, userId: string) => Promise<PhotoResult>,
): Promise<PhotoResult> {
  try {
    const session = await anySession();
    if (!session) return { status: "forbidden" };
    return await run({ session: session.supabase, admin: createAdminClient() }, session.userId);
  } catch (error) {
    console.error(`ownPhoto: ${error instanceof Error ? error.name : "unknown error"}`);
    return { status: "error" };
  }
}

/** "Agregar foto" and "Cambiar foto". */
export async function saveOwnPhotoAction(data: FormData): Promise<PhotoResult> {
  return ownPhoto((clients, userId) => saveProfilePhoto(clients, userId, data.get(PHOTO_FIELD)));
}

/** "Quitar foto". */
export async function removeOwnPhotoAction(): Promise<PhotoResult> {
  return ownPhoto(removeProfilePhoto);
}
