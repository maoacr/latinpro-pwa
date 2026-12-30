import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import type { Database } from "@/lib/supabase/database.types";

/*
 * When the reminders go out (ADR-0010, ADR-0012): the admin chooses among a few values, the
 * database reads them each time (queue_class_reminders, queue_payment_reminders).
 */

export type ReminderSettings = { everyDays: number; hour: number; leadMinutes: number };

const KEYS = {
  everyDays: "payment_reminder_every_days",
  hour: "payment_reminder_hour",
  leadMinutes: "class_reminder_lead_minutes",
} as const satisfies Record<keyof ReminderSettings, string>;

export const REMINDER_DEFAULTS: ReminderSettings = { everyDays: 2, hour: 9, leadMinutes: 60 };

export type Option = { value: number; label: string };

const clock = (hour: number) => `${String(hour).padStart(2, "0")}:00`;

/** In the day only: nobody wants to be told to pay at night. */
export const REMINDER_OPTIONS: Record<keyof ReminderSettings, readonly Option[]> = {
  everyDays: [
    { value: 1, label: "Todos los días" },
    ...[2, 3, 4, 5, 7].map((days) => ({ value: days, label: `Cada ${days} días` })),
  ],
  hour: Array.from({ length: 14 }, (_, index) => ({ value: index + 7, label: clock(index + 7) })),
  leadMinutes: [
    { value: 30, label: "30 minutos antes" },
    { value: 60, label: "1 hora antes" },
    { value: 120, label: "2 horas antes" },
    { value: 180, label: "3 horas antes" },
    { value: 720, label: "12 horas antes" },
    { value: 1440, label: "1 día antes" },
  ],
};

const oneOf = (key: keyof ReminderSettings) =>
  z.number().refine((value) => REMINDER_OPTIONS[key].some((option) => option.value === value));

export const reminderSettingsSchema = z.object({
  everyDays: oneOf("everyDays"),
  hour: oneOf("hour"),
  leadMinutes: oneOf("leadMinutes"),
});

type Client = SupabaseClient<Database>;

export async function loadReminderSettings(client: Client): Promise<ReminderSettings> {
  const { data, error } = await client.from("settings").select("key, value").in("key", Object.values(KEYS));
  if (error) throw new Error(`settings: ${error.code}`);
  const stored = (name: keyof ReminderSettings) => {
    const value = data.find(({ key }) => key === KEYS[name])?.value;
    return typeof value === "number" ? value : REMINDER_DEFAULTS[name];
  };
  return { everyDays: stored("everyDays"), hour: stored("hour"), leadMinutes: stored("leadMinutes") };
}

/** In one statement, and only what changed: each change is audited. */
export async function saveReminderSettings(client: Client, settings: ReminderSettings): Promise<void> {
  const current = await loadReminderSettings(client);
  const names = (Object.keys(KEYS) as (keyof ReminderSettings)[]).filter((name) => settings[name] !== current[name]);
  if (names.length === 0) return;
  const { error } = await client
    .from("settings")
    .upsert(names.map((name) => ({ key: KEYS[name], value: settings[name], is_public: true })));
  if (error) throw new Error(`settings: ${error.code}`);
}
