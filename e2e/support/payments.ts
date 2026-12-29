import { type SupabaseClient, createClient } from "@supabase/supabase-js";

import { INTERNAL_EMAIL_DOMAIN, type TestAccount } from "./local-supabase";

/*
 * Payment fixtures for the athlete "Pagos" E2E (S3): charges through
 * public.create_plan_charge (service role, as the day-1 job), rejections through
 * public.reject_payment as a signed-in admin, and the stored payment as the admin sees it.
 */

/** The plan charge of `period` for an athlete with a plan in force; returns its payment id. */
export async function createCharge(client: SupabaseClient, athleteId: string, period: string): Promise<string> {
  const charge = await client.rpc("create_plan_charge", { p_athlete_id: athleteId, p_period: period });
  if (charge.error) throw new Error(`create_plan_charge: ${charge.error.message}`);
  const { data, error } = await client.from("payments").select("id").eq("charge_id", charge.data).single();
  if (error) throw new Error(`payments: ${error.message}`);
  return data.id as string;
}

export type StoredPayment = {
  status: string;
  receipt_path: string | null;
  receipt_mime_type: string | null;
  paid_on: string | null;
  transfer_reference: string | null;
  rejection_reason: string | null;
};

export async function paymentOf(client: SupabaseClient, paymentId: string): Promise<StoredPayment> {
  const { data, error } = await client
    .from("payments")
    .select("status, receipt_path, receipt_mime_type, paid_on, transfer_reference, rejection_reason")
    .eq("id", paymentId)
    .single();
  if (error) throw new Error(`payments: ${error.message}`);
  return data as StoredPayment;
}

/** Objects in the athlete's receipts folder. */
export async function receiptObjects(client: SupabaseClient, athleteId: string): Promise<string[]> {
  const { data, error } = await client.storage.from("receipts").list(athleteId);
  if (error) throw new Error(`receipts: ${error.message}`);
  return (data ?? []).map((object) => object.name);
}

export async function removeReceipts(client: SupabaseClient, athleteIds: readonly string[]) {
  for (const id of athleteIds) {
    const names = await receiptObjects(client, id);
    if (names.length) await client.storage.from("receipts").remove(names.map((name) => `${id}/${name}`));
  }
}

/** reject_payment as the given admin (it checks the admin session). */
export async function rejectPayment(admin: TestAccount, paymentId: string, reason: string) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
  const client = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
  const signedIn = await client.auth.signInWithPassword({
    email: `${admin.username}@${INTERNAL_EMAIL_DOMAIN}`,
    password: admin.password,
  });
  if (signedIn.error) throw new Error(`admin sign-in: ${signedIn.error.message}`);
  const { error } = await client.rpc("reject_payment", { p_payment_id: paymentId, p_reason: reason });
  if (error) throw new Error(`reject_payment: ${error.message}`);
  await client.auth.signOut();
}

/** Bre-B key with an account holder (L60); returns its id for cleanup. */
export async function createBrebKey(
  client: SupabaseClient,
  key: { label: string; key: string; accountHolder: string | null },
): Promise<string> {
  const { data, error } = await client
    .from("breb_keys")
    .insert({ label: key.label, key: key.key, account_holder: key.accountHolder })
    .select("id")
    .single();
  if (error) throw new Error(`breb_keys: ${error.message}`);
  return data.id as string;
}

export async function deleteBrebKeys(client: SupabaseClient, ids: readonly string[]) {
  if (ids.length) await client.from("breb_keys").delete().in("id", ids);
}
