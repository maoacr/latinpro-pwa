import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { MANUAL_NOTE_REQUIRED, MANUAL_WARNING, REJECT_REASON_REQUIRED } from "@/lib/payments/admin";

import { PAYMENT_ACTION_INPUT, PAYMENT_ACTION_STALE, ReviewActions, type ReviewActionsProps } from "./review-actions";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, refresh: vi.fn() }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

function setup(props: Partial<ReviewActionsProps> = {}) {
  const ok = { status: "saved" } as const;
  const confirmAction = vi.fn<ReviewActionsProps["confirmAction"]>().mockResolvedValue(ok);
  const rejectAction = vi.fn<ReviewActionsProps["rejectAction"]>().mockResolvedValue(ok);
  const manualAction = vi.fn<ReviewActionsProps["manualAction"]>().mockResolvedValue(ok);
  render(
    <ReviewActions
      status="to_confirm"
      athleteName="Sofía Ramírez"
      month="enero"
      amount="$180.000"
      returnHref="/admin/pagos"
      confirmAction={confirmAction}
      rejectAction={rejectAction}
      manualAction={manualAction}
      {...props}
    />,
  );
  return { confirmAction, rejectAction, manualAction };
}

const click = (name: string) => act(async () => fireEvent.click(screen.getByRole("button", { name })));

describe("ReviewActions (Admin · pagos comprobante / confirmar / rechazar)", () => {
  it("offers confirm, reject and manual payment for a receipt to confirm", () => {
    setup();
    expect(screen.getByRole("button", { name: "Confirmar pago" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Rechazar" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Registrar pago manual" })).toBeInTheDocument();
  });

  it("offers only the manual payment for a pending payment", () => {
    setup({ status: "pending" });
    expect(screen.queryByRole("button", { name: "Confirmar pago" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Rechazar" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Registrar pago manual" })).toBeInTheDocument();
  });

  it("offers nothing once the payment is confirmed", () => {
    setup({ status: "confirmed" });
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("closes the manual payment dialog and clears the note after saving (another open month may follow)", async () => {
    setup({ status: "pending" });
    await click("Registrar pago manual");
    const dialog = screen.getByRole("alertdialog");
    fireEvent.change(within(dialog).getByLabelText(/Motivo del pago manual/), { target: { value: "Efectivo" } });
    await act(async () => fireEvent.click(within(dialog).getByRole("button", { name: "Registrar pago manual" })));
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    await click("Registrar pago manual");
    expect(within(screen.getByRole("alertdialog")).getByLabelText(/Motivo del pago manual/)).toHaveValue("");
  });

  it("explains a rejected input instead of a state change", async () => {
    setup({ rejectAction: vi.fn<ReviewActionsProps["rejectAction"]>().mockResolvedValue({ status: "invalid_input" }) });
    await click("Rechazar");
    const dialog = screen.getByRole("alertdialog");
    fireEvent.change(within(dialog).getByLabelText(/Motivo del rechazo/), { target: { value: "x" } });
    await act(async () => fireEvent.click(within(dialog).getByRole("button", { name: "Rechazar pago" })));
    expect(within(dialog).getByText(PAYMENT_ACTION_INPUT)).toBeInTheDocument();
  });

  it("confirms after the designed confirmation and returns to the inbox", async () => {
    const { confirmAction } = setup();
    await click("Confirmar pago");
    const dialog = screen.getByRole("alertdialog", { name: "¿Confirmar el pago de Sofía Ramírez?" });
    expect(dialog).toHaveTextContent("Monto esperado $180.000 · enero. La deportista verá el pago como Confirmado.");
    await act(async () => fireEvent.click(within(dialog).getByRole("button", { name: "Confirmar pago" })));
    expect(confirmAction).toHaveBeenCalledTimes(1);
    expect(push).toHaveBeenCalledWith("/admin/pagos");
  });

  it("requires a written reason to reject, then sends it with the quick reason", async () => {
    const { rejectAction } = setup();
    await click("Rechazar");
    const dialog = screen.getByRole("alertdialog", { name: "Rechazar comprobante de Sofía Ramírez" });
    expect(dialog).toHaveTextContent("La deportista verá el motivo y podrá subir un nuevo comprobante.");
    await act(async () => fireEvent.click(within(dialog).getByRole("button", { name: "Rechazar pago" })));
    expect(within(dialog).getByText(REJECT_REASON_REQUIRED)).toBeInTheDocument();
    expect(rejectAction).not.toHaveBeenCalled();

    fireEvent.click(within(dialog).getByRole("radio", { name: "Ilegible" }));
    fireEvent.change(within(dialog).getByLabelText(/Motivo del rechazo/), { target: { value: "No se ve el monto" } });
    await act(async () => fireEvent.click(within(dialog).getByRole("button", { name: "Rechazar pago" })));
    expect(rejectAction).toHaveBeenCalledWith({ quick: "Ilegible", text: "No se ve el monto" });
  });

  it("shows the manual payment warning and requires its note", async () => {
    const { manualAction } = setup();
    await click("Registrar pago manual");
    const dialog = screen.getByRole("alertdialog", { name: "Registrar pago manual" });
    expect(dialog).toHaveTextContent(MANUAL_WARNING);
    await act(async () => fireEvent.click(within(dialog).getByRole("button", { name: "Registrar pago manual" })));
    expect(within(dialog).getByText(MANUAL_NOTE_REQUIRED)).toBeInTheDocument();
    expect(manualAction).not.toHaveBeenCalled();
    fireEvent.change(within(dialog).getByLabelText(/Motivo del pago manual/), { target: { value: "Pagó en efectivo" } });
    await act(async () => fireEvent.click(within(dialog).getByRole("button", { name: "Registrar pago manual" })));
    expect(manualAction).toHaveBeenCalledWith("Pagó en efectivo");
  });

  it("keeps the dialog open with an explanation when the payment already changed", async () => {
    setup({ confirmAction: vi.fn<ReviewActionsProps["confirmAction"]>().mockResolvedValue({ status: "invalid" }) });
    await click("Confirmar pago");
    const dialog = screen.getByRole("alertdialog");
    await act(async () => fireEvent.click(within(dialog).getByRole("button", { name: "Confirmar pago" })));
    expect(within(dialog).getByText(PAYMENT_ACTION_STALE)).toBeInTheDocument();
  });
});
