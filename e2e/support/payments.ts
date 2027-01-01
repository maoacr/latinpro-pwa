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
  manual?: boolean;
  manual_note?: string | null;
  receipt_path: string | null;
  receipt_mime_type: string | null;
  paid_on: string | null;
  transfer_reference: string | null;
  rejection_reason: string | null;
};

export async function paymentOf(client: SupabaseClient, paymentId: string): Promise<StoredPayment> {
  const { data, error } = await client
    .from("payments")
    .select("status, receipt_path, receipt_mime_type, paid_on, transfer_reference, rejection_reason, manual, manual_note")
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

/** Ends only this session: by default signOut() also ends the one open in the browser. */
const LOCAL = { scope: "local" } as const;

/** A client signed in as the given account (anon key + password). */
async function signedIn(account: TestAccount): Promise<SupabaseClient> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
  const client = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
  const result = await client.auth.signInWithPassword({
    email: `${account.username}@${INTERNAL_EMAIL_DOMAIN}`,
    password: account.password,
  });
  if (result.error) throw new Error(`sign-in ${account.username}: ${result.error.message}`);
  return client;
}

/** reject_payment as the given admin (it checks the admin session). */
export async function rejectPayment(admin: TestAccount, paymentId: string, reason: string) {
  const client = await signedIn(admin);
  const { error } = await client.rpc("reject_payment", { p_payment_id: paymentId, p_reason: reason });
  if (error) throw new Error(`reject_payment: ${error.message}`);
  await client.auth.signOut(LOCAL);
}

/** The athlete uploads a PDF receipt and submits it with a reference, as the app does. */
export async function submitReceiptAs(athlete: TestAccount, paymentId: string, reference: string): Promise<string> {
  const client = await signedIn(athlete);
  const path = `${athlete.id}/e2e-${Date.now()}.pdf`;
  const pdf = new Blob(["%PDF-1.4\n%%EOF\n"], { type: "application/pdf" });
  const uploaded = await client.storage.from("receipts").upload(path, pdf, { contentType: "application/pdf" });
  if (uploaded.error) throw new Error(`receipts upload: ${uploaded.error.message}`);
  const { error } = await client.rpc("submit_payment_receipt", {
    p_payment_id: paymentId,
    p_receipt_path: path,
    p_paid_on: null,
    p_transfer_reference: reference,
  });
  if (error) throw new Error(`submit_payment_receipt: ${error.message}`);
  await client.auth.signOut(LOCAL);
  return path;
}

/**
 * A confirmed payment whose receipt expired yesterday. Written by hand because nobody can move the
 * date of a receipt that was submitted (ADR-0014).
 */
export async function giveExpiredReceipt(client: SupabaseClient, athleteId: string, paymentId: string) {
  const path = `${athleteId}/e2e-expired-${Date.now()}.pdf`;
  const pdf = new Blob(["%PDF-1.4\n%%EOF\n"], { type: "application/pdf" });
  const uploaded = await client.storage.from("receipts").upload(path, pdf, { contentType: "application/pdf" });
  if (uploaded.error) throw new Error(`receipts upload: ${uploaded.error.message}`);
  const day = 24 * 60 * 60 * 1000;
  const { error } = await client
    .from("payments")
    .update({
      status: "confirmed",
      confirmed_at: new Date(Date.now() - 365 * day).toISOString(),
      submitted_at: new Date(Date.now() - 366 * day).toISOString(),
      receipt_path: path,
      receipt_mime_type: "application/pdf",
      receipt_expires_at: new Date(Date.now() - day).toISOString(),
    })
    .eq("id", paymentId);
  if (error) throw new Error(`payments: ${error.message}`);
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
