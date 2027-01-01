import type { Metadata } from "next";
import { io } from "next/cache";
import { Suspense } from "react";

import { AcademyRulesForm } from "@/components/admin/settings/academy-rules";
import { AccountLinks } from "@/components/admin/settings/account-links";
import { AuditLink } from "@/components/admin/settings/audit-link";
import { BrebKeysManager } from "@/components/admin/settings/breb-keys-manager";
import { ReminderSettingsForm } from "@/components/admin/settings/reminder-settings";
import { FreshOnVisit } from "@/components/fresh-on-visit";
import { Toaster } from "@/components/ui/sonner";
import { reminderStart } from "@/lib/catalog/academy-rules";
import { loadAcademySettings } from "@/lib/catalog/academy-rules-data";
import { loadAllBrebKeys } from "@/lib/catalog/breb-keys-data";
import { loadReminderSettings } from "@/lib/notices/settings";
import { createClient } from "@/lib/supabase/server";

import { deleteBrebKeysAction, saveAcademyRulesAction, saveBrebKeyAction, saveRemindersAction } from "./actions";

export const metadata: Metadata = {
  title: "Configuración",
  robots: { index: false },
};

async function Settings() {
  await io();
  const client = await createClient();
  const [keys, reminders, academy] = await Promise.all([
    loadAllBrebKeys(client),
    loadReminderSettings(client),
    loadAcademySettings(client, new Date()),
  ]);
  return (
    <div className="flex flex-col gap-8">
      <FreshOnVisit>
        <AcademyRulesForm settings={academy} saveAction={saveAcademyRulesAction} />
        <ReminderSettingsForm
          settings={reminders}
          startsOn={reminderStart(academy.rules.dueDay, academy.dueDayChange)}
          saveAction={saveRemindersAction}
        />
      </FreshOnVisit>
      <BrebKeysManager keys={keys} saveAction={saveBrebKeyAction} deleteAction={deleteBrebKeysAction} />
      <AccountLinks />
      <AuditLink />
    </div>
  );
}

/**
 * "Admin · movil|tablet|escritorio · configuracion" (P4c / S4; ADR-0034, ADR-0036, ADR-0039,
 * L61): the rules of the academy, the reminders, the Bre-B keys and the ways to the accounts (L97)
 * and to the audit log (L99). The terms of the artboard belong to a later task.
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
