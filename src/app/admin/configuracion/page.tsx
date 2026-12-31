import type { Metadata } from "next";
import { io } from "next/cache";
import { Suspense } from "react";

import { BrebKeysManager } from "@/components/admin/settings/breb-keys-manager";
import { ReminderSettingsForm } from "@/components/admin/settings/reminder-settings";
import { Toaster } from "@/components/ui/sonner";
import { loadAllBrebKeys } from "@/lib/catalog/breb-keys-data";
import { loadReminderSettings } from "@/lib/notices/settings";
import { loadPaymentSettings } from "@/lib/payments/athlete-data";
import { createClient } from "@/lib/supabase/server";

import { deleteBrebKeysAction, saveBrebKeyAction, saveRemindersAction } from "./actions";

export const metadata: Metadata = {
  title: "Configuración",
  robots: { index: false },
};

async function Settings() {
  await io();
  const client = await createClient();
  const [keys, reminders, { dueEndDay }] = await Promise.all([
    loadAllBrebKeys(client),
    loadReminderSettings(client),
    loadPaymentSettings(client),
  ]);
  return (
    <div className="flex flex-col gap-8">
      <ReminderSettingsForm settings={reminders} dueEndDay={dueEndDay} saveAction={saveRemindersAction} />
      <BrebKeysManager keys={keys} saveAction={saveBrebKeyAction} deleteAction={deleteBrebKeysAction} />
    </div>
  );
}

/**
 * "Admin · movil|tablet|escritorio · configuracion" (P4c / S4; ADR-0034, ADR-0039, L61):
 * the reminders and the Bre-B keys. Data retention and terms of the artboard belong to
 * later tasks.
 */
export default function SettingsPage() {
  return (
    <>
      <Suspense fallback={null}>
        <Settings />
      </Suspense>
      <Toaster position="top-center" />
    </>
  );
}
