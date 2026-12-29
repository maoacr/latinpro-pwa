import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { CHARGE_MESSAGES } from "@/lib/payments/charge-form";

import { CHARGE_STALE, FirstMonthChargeButton, type FirstMonthChargeButtonProps } from "./first-month-charge";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, refresh: vi.fn() }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

async function open(props: Partial<FirstMonthChargeButtonProps> = {}) {
  const action = vi.fn<FirstMonthChargeButtonProps["action"]>().mockResolvedValue({ status: "saved" });
  render(
    <FirstMonthChargeButton
      kind="adjust"
      summary="Pago de enero"
      current={{ classes: 5, amountCop: 112500 }}
      plan={{ priceCop: 180000, classesPerMonth: 8 }}
      returnHref="/admin/pagos/1"
      action={action}
      {...props}
    />,
  );
  await act(async () => fireEvent.click(screen.getByRole("button")));
  const dialog = within(screen.getByRole("alertdialog"));
  const field = (name: RegExp) => dialog.getByLabelText(name);
  const fill = (name: RegExp, value: string) => fireEvent.change(field(name), { target: { value } });
  const save = (name: string) => act(async () => fireEvent.click(dialog.getByRole("button", { name })));
  return { action, dialog, field, fill, save };
}

describe("FirstMonthChargeButton (ADR-0037 L59)", () => {
  it("adjusts the classes, suggesting their price with the package of the charge", async () => {
    const { action, field, fill, save } = await open();
    expect(field(/Clases que paga/)).toHaveValue("5");
    expect(field(/Valor en COP/)).toHaveValue("112500");
    fill(/Clases que paga/, "4");
    expect(field(/Valor en COP/)).toHaveValue("90000");
    fill(/Motivo/, "Festivo el 23");
    await save("Guardar ajuste");
    expect(action).toHaveBeenCalledExactlyOnceWith({ classes: "4", amount: "90000", reason: "Festivo el 23" });
    expect(push).toHaveBeenCalledWith("/admin/pagos/1");
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("keeps the amount the admin writes", async () => {
    const { action, fill, save } = await open();
    fill(/Valor en COP/, "80000");
    fill(/Motivo/, "Descuento");
    await save("Guardar ajuste");
    expect(action).toHaveBeenCalledWith({ classes: "5", amount: "80000", reason: "Descuento" });
  });

  it("needs a reason", async () => {
    const { action, field, save } = await open();
    await save("Guardar ajuste");
    expect(field(/Motivo/)).toHaveAccessibleDescription(CHARGE_MESSAGES.reasonRequired);
    expect(field(/Motivo/)).toHaveAttribute("aria-invalid", "true");
    expect(action).not.toHaveBeenCalled();
  });

  it("creates a charge from blank, without a suggested price", async () => {
    const { action, field, fill, save } = await open({ kind: "create", current: undefined, plan: undefined });
    fill(/Clases que paga/, "3");
    expect(field(/Valor en COP/)).toHaveValue("");
    await save("Crear cobro");
    expect(field(/Valor en COP/)).toHaveAccessibleDescription(CHARGE_MESSAGES.amount);
    fill(/Valor en COP/, "67500");
    fill(/Motivo/, "Entró sin grupo");
    await save("Crear cobro");
    expect(action).toHaveBeenCalledExactlyOnceWith({ classes: "3", amount: "67500", reason: "Entró sin grupo" });
  });

  it("says when the charge changed meanwhile and keeps what was written", async () => {
    const { action, dialog, field, fill, save } = await open();
    action.mockResolvedValue({ status: "invalid" });
    fill(/Motivo/, "Festivo");
    await save("Guardar ajuste");
    expect(dialog.getByRole("alert")).toHaveTextContent(CHARGE_STALE);
    expect(field(/Motivo/)).toHaveValue("Festivo");
  });
});
