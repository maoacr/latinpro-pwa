import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { SaveRulesResult } from "@/app/admin/configuracion/actions";
import type { AcademySettings } from "@/lib/catalog/academy-rules";

import { AcademyRulesForm } from "./academy-rules";

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

const settings = (rules: Partial<AcademySettings["rules"]> = {}): AcademySettings => ({
  rules: { dueDay: 5, coachDays: 7, noticeHours: 24, maxPerHour: 3, retentionMonths: 12, ...rules },
  dueDayChange: { fromMonth: "2027-02-01", currentDay: 5 },
});

const show = (status: SaveRulesResult["status"] = "saved", current = settings()) => {
  const save = vi.fn(async () => ({ status }));
  const view = render(<AcademyRulesForm settings={current} saveAction={save} />);
  return { save, update: (next: AcademySettings) => view.rerender(<AcademyRulesForm settings={next} saveAction={save} />) };
};
const field = (name: RegExp) => screen.getByLabelText(name);
const choose = (name: RegExp, value: number) => fireEvent.change(field(name), { target: { value: String(value) } });
const submit = () => act(async () => void fireEvent.click(screen.getByRole("button", { name: "Guardar reglas" })));

describe("AcademyRulesForm", () => {
  it("shows each rule and saves only the ones she changes", async () => {
    const { save } = show();
    expect(field(/^Último día para pagar/)).toHaveDisplayValue("Día 5");
    expect(field(/^Plazo para marcar/)).toHaveDisplayValue("7 días");
    expect(field(/^Aviso para/)).toHaveDisplayValue("24 horas antes");
    expect(field(/^Personalizadas a la misma hora/)).toHaveDisplayValue("3 clases");
    expect(field(/^Conservar los comprobantes/)).toHaveDisplayValue("12 meses");
    choose(/^Aviso para/, 48);
    choose(/^Plazo para marcar/, 10);
    choose(/^Plazo para marcar/, 7);
    await submit();
    expect(save).toHaveBeenCalledWith({ noticeHours: 48 }, "2027-02-01");
    expect(toast.success).toHaveBeenCalledWith("Reglas guardadas.");
  });

  it("says from when a new day to pay counts, before and after saving it", () => {
    const { update } = show();
    const day = field(/^Último día para pagar/);
    expect(day).toHaveAccessibleDescription(/^Si lo cambias, empieza el 1 de febrero\./);
    choose(/^Último día para pagar/, 10);
    expect(day).toHaveAccessibleDescription(/^Empieza el 1 de febrero; enero sigue con el día 5\./);
    update(settings({ dueDay: 10 }));
    expect(day).toHaveDisplayValue("Día 10");
    expect(day).toHaveAccessibleDescription(/^Empieza el 1 de febrero; enero sigue con el día 5\./);
  });

  it("follows what another admin saved in the ones she did not touch", async () => {
    const { save, update } = show();
    choose(/^Plazo para marcar/, 3);
    update(settings({ noticeHours: 72 }));
    expect(field(/^Aviso para/)).toHaveDisplayValue("72 horas antes");
    await submit();
    expect(save).toHaveBeenCalledWith({ coachDays: 3 }, "2027-02-01");
  });

  it.each([
    ["month_changed", /^Empezó otro mes/],
    ["forbidden", /^No tienes permiso/],
    ["error", /^No pudimos guardar/],
  ] as const)("on %s keeps what she chose and says why", async (status, message) => {
    show(status);
    choose(/^Plazo para marcar/, 3);
    await submit();
    expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(message));
    expect(field(/^Plazo para marcar/)).toHaveDisplayValue("3 días");
  });

  it("keeps a value set by hand", () => {
    show("saved", settings({ noticeHours: 30 }));
    expect(field(/^Aviso para/)).toHaveDisplayValue("30");
  });
});
