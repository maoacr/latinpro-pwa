import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { SentReminder } from "@/lib/notices/data";
import { parseReminderParams, reminderSubject, remindersHref } from "@/lib/notices/reminders";
import { REMINDER_DEFAULTS, loadReminderSettings, reminderSettingsSchema, saveReminderSettings } from "@/lib/notices/settings";

import { ReminderSettingsForm } from "./reminder-settings";
import { SentReminders } from "./sent-reminders";

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

const ID = "3f0e8c1a-1111-4222-8333-444455556666";

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

describe("ReminderSettingsForm", () => {
  const show = (saveAction = vi.fn(async () => ({ status: "saved" as "saved" | "forbidden" | "error" }))) => {
    render(<ReminderSettingsForm settings={REMINDER_DEFAULTS} startsOn="el día 6 de cada mes" saveAction={saveAction} />);
    return saveAction;
  };
  const submit = () =>
    act(async () => void fireEvent.click(screen.getByRole("button", { name: "Guardar recordatorios" })));

  it("shows what is set and saves what she chooses", async () => {
    const save = show();
    expect(screen.getByLabelText("Pago pendiente")).toHaveDisplayValue("Cada 2 días");
    expect(screen.getByLabelText("Hora del aviso de pago")).toHaveDisplayValue("09:00");
    expect(screen.getByLabelText("Clase")).toHaveDisplayValue("1 hora antes");
    expect(screen.getByText(/empieza el día 6 de cada mes/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Clase"), { target: { value: "120" } });
    await submit();
    expect(save).toHaveBeenCalledWith({ everyDays: 2, hour: 9, leadMinutes: 120 });
    expect(toast.success).toHaveBeenCalledOnce();
  });

  it("says when it could not", async () => {
    show(vi.fn(async () => ({ status: "error" as const })));
    await submit();
    expect(toast.error).toHaveBeenCalledWith("No pudimos guardar los recordatorios. Inténtalo de nuevo.");
  });

  it("keeps a value set by hand", () => {
    render(<ReminderSettingsForm settings={{ ...REMINDER_DEFAULTS, leadMinutes: 45 }} startsOn="el día 6 de cada mes" saveAction={vi.fn()} />);
    expect(screen.getByLabelText("Clase")).toHaveDisplayValue("45");
  });
});

describe("reminder settings", () => {
  const client = (rows: { key: string; value: unknown }[]) => {
    const upsert = vi.fn(async () => ({ error: null }));
    return { upsert, from: () => ({ select: () => ({ in: async () => ({ data: rows, error: null }) }), upsert }) };
  };

  it("accepts only the values offered", () => {
    expect(reminderSettingsSchema.safeParse(REMINDER_DEFAULTS).success).toBe(true);
    for (const wrong of [{ everyDays: 0 }, { hour: 3 }, { leadMinutes: 100_000 }, { hour: "9" }]) {
      expect(reminderSettingsSchema.safeParse({ ...REMINDER_DEFAULTS, ...wrong }).success).toBe(false);
    }
  });

  it("uses the values of the academy when one is missing", async () => {
    const stored = client([{ key: "payment_reminder_hour", value: 8 }]);
    expect(await loadReminderSettings(stored as never)).toEqual({ ...REMINDER_DEFAULTS, hour: 8 });
  });

  it("writes only what changed", async () => {
    const stored = client([]);
    await saveReminderSettings(stored as never, REMINDER_DEFAULTS);
    expect(stored.upsert).not.toHaveBeenCalled();
    await saveReminderSettings(stored as never, { ...REMINDER_DEFAULTS, hour: 10 });
    expect(stored.upsert).toHaveBeenCalledWith([{ key: "payment_reminder_hour", value: 10, is_public: true }]);
  });
});

describe("SentReminders", () => {
  const payment = (id: string, status: SentReminder["status"]): SentReminder => ({
    id,
    athleteName: "Sofía Ramírez",
    content: { kind: "payment_due", data: { periods: ["2027-01-01"] } },
    at: "2027-01-08T14:00:00Z",
    status,
  });

  it("tells how far each one got", () => {
    render(
      <SentReminders
        kind="payment_due"
        page={1}
        hasMore={false}
        reminders={[payment("1", "sent"), payment("2", "no_device"), payment("3", "failed")]}
      />,
    );
    const rows = within(screen.getByRole("region", { name: "Recordatorios enviados" })).getAllByRole("listitem");
    expect(rows.map((row) => row.textContent)).toEqual([
      expect.stringMatching(/^Pago de enero · Sofía Ramírez.*09:00Enviado$/),
      expect.stringMatching(/Solo en la app$/),
      expect.stringMatching(/No salió$/),
    ]);
    expect(screen.queryByRole("navigation", { name: "Páginas" })).toBeNull();
  });

  it("goes back and forth between pages, and says when there are none", () => {
    const { rerender } = render(<SentReminders kind="class_reminder" page={2} hasMore reminders={[payment("1", "sent")]} />);
    expect(screen.getByRole("link", { name: "Más recientes" })).toHaveAttribute(
      "href",
      "/admin/configuracion/recordatorios?tipo=clase",
    );
    expect(screen.getByRole("link", { name: "Anteriores" })).toHaveAttribute(
      "href",
      "/admin/configuracion/recordatorios?tipo=clase&pagina=3",
    );
    rerender(<SentReminders kind="class_reminder" page={1} hasMore={false} reminders={[]} />);
    expect(screen.getByRole("heading", { name: "Aún no hay recordatorios" })).toBeInTheDocument();
  });

  it("reads its address", () => {
    expect(parseReminderParams({})).toEqual({ kind: "payment_due", page: 1 });
    expect(parseReminderParams({ tipo: "clase", pagina: "3" })).toEqual({ kind: "class_reminder", page: 3 });
    expect(parseReminderParams({ tipo: "otro", pagina: "-1" })).toEqual({ kind: "payment_due", page: 1 });
    expect(remindersHref("payment_due")).toBe("/admin/configuracion/recordatorios");
  });

  it("names the class or the months", () => {
    expect(reminderSubject({ kind: "payment_due", data: { periods: ["2026-12-01", "2027-01-01"] } })).toBe(
      "Pagos de diciembre y enero",
    );
    expect(
      reminderSubject({
        kind: "class_reminder",
        data: { groupId: ID, groupName: "Nivel 2", date: "2027-01-08", startsAt: "16:00", endsAt: "18:00" },
      }),
    ).toBe("Clase del viernes 8 de enero, 16:00");
  });
});
