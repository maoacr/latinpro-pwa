import "server-only";

import { revalidatePath } from "next/cache";

import { UUID } from "@/lib/athletes/schema";
import { createClient } from "@/lib/supabase/server";

import type { BookingResult } from "./classes";

/*
 * What the server actions of the personalized classes have in common. The database checks who
 * asks and the rules, so an action is safe on its own; one change shows in the screens of
 * the three roles, so everything private is read again.
 */

type Client = Awaited<ReturnType<typeof createClient>>;

const ERROR: BookingResult = { status: "error" };

/** `ids`: the ones that came from the browser; a wrong one never reaches the database. */
export async function changeClass(
  context: string,
  ids: readonly string[],
  run: (client: Client) => Promise<BookingResult>,
): Promise<BookingResult> {
  if (!ids.every((id) => UUID.test(id))) return ERROR;
  try {
    const result = await run(await createClient());
    if (result.status === "saved") revalidatePath("/", "layout");
    return result;
  } catch (error) {
    console.error(`${context}: ${error instanceof Error ? error.message : String(error)}`);
    return ERROR;
  }
}
