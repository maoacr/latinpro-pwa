import type { Metadata } from "next";
import { io } from "next/cache";
import { Suspense } from "react";

import { BrebKeysManager } from "@/components/admin/settings/breb-keys-manager";
import { Toaster } from "@/components/ui/sonner";
import { loadAllBrebKeys } from "@/lib/catalog/breb-keys-data";
import { createClient } from "@/lib/supabase/server";

import { deleteBrebKeysAction, saveBrebKeyAction } from "./actions";

export const metadata: Metadata = {
  title: "Configuración",
  robots: { index: false },
};

async function Settings() {
  await io();
  const keys = await loadAllBrebKeys(await createClient());
  return <BrebKeysManager keys={keys} saveAction={saveBrebKeyAction} deleteAction={deleteBrebKeysAction} />;
}

/**
 * "Admin · movil|tablet|escritorio · configuracion" (P4c / S4; ADR-0034, L61): for now
 * only the Bre-B keys card. Reminders, data retention and terms of the artboard belong
 * to later tasks.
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
