import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { alertsSeen, redirectingAction } from "@/lib/actions/test-support";

import { PLAN_REQUIRED, PLAN_SERVER_ERROR, PLAN_UNAVAILABLE, PlanChooser, type PlanChooserProps } from "./plan-chooser";

const P8 = "6f1c2a4e-8b3d-4c5e-9f7a-1b2c3d4e5f60";
const P12 = "6f1c2a4e-8b3d-4c5e-9f7a-1b2c3d4e5f61";

const LEVEL_2 = { discipline: "Gimnasia artística", hasLevels: true, modality: "competitive", level: 2 } as const;

function setup(props: Partial<PlanChooserProps> = {}) {
  const submitAction = vi.fn<PlanChooserProps["submitAction"]>().mockResolvedValue({ status: "saved" });
  render(
    <PlanChooser
      heading="h1"
      lead="Puedes cambiarlo el mes siguiente desde Mi plan."
      packages={[
        { id: P8, name: "Paquete de 8 clases", ...LEVEL_2, priceCop: 180000 },
        { id: P12, name: "Paquete de 12 clases", ...LEVEL_2, priceCop: 240000 },
      ]}
      unitPriceCop={45000}
      month="2031-01-01"
      tiers={[{ id: "t4", quantity: 4, priceCop: 160000, active: true }]}
      submitAction={submitAction}
      {...props}
    />,
  );
  return { submitAction };
}

const total = () => screen.getByTestId("plan-total");

describe("PlanChooser (Primer ingreso · elegir plan)", () => {
  it("shows the designed heading, every package with its monthly price and level", () => {
    setup();
    expect(screen.getByRole("heading", { level: 1, name: "Elige tu plan" })).toBeInTheDocument();
    expect(screen.getByText("Puedes cambiarlo el mes siguiente desde Mi plan.")).toBeInTheDocument();
    const p8 = screen.getByRole("radio", { name: "Paquete de 8 clases" });
    expect(p8).toHaveAccessibleDescription("$180.000 COP por mes · Nivel 2");
    expect(p8).not.toBeChecked();
    expect(screen.getByRole("radio", { name: /Paquete de 12 clases/ })).not.toBeChecked();
    expect(total()).toHaveTextContent("$ — COP");
  });

  it("totals the package and the personalized classes (tier price for an exact quantity)", () => {
    setup();
    fireEvent.click(screen.getByRole("radio", { name: /Paquete de 8 clases/ }));
    expect(total()).toHaveTextContent("$180.000 COP");
    expect(screen.queryByRole("button", { name: "Agregar una clase" })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("switch", { name: "Plan personalizado" }));
    expect(screen.getByRole("switch", { name: "Plan personalizado" })).toHaveAttribute("aria-checked", "true");
    expect(screen.getByTestId("plan-quantity")).toHaveTextContent("1");
    expect(screen.getByRole("button", { name: "Quitar una clase" })).toBeDisabled();
    expect(total()).toHaveTextContent("$225.000 COP");

    fireEvent.click(screen.getByRole("button", { name: "Agregar una clase" }));
    fireEvent.click(screen.getByRole("button", { name: "Agregar una clase" }));
    expect(total()).toHaveTextContent("$315.000 COP");
    fireEvent.click(screen.getByRole("button", { name: "Agregar una clase" }));
    expect(screen.getByTestId("plan-quantity")).toHaveTextContent("4");
    expect(total()).toHaveTextContent("$340.000 COP");
  });

  it("shows the price of a class and the bundles with their saving, and picks one (brief 3.3)", () => {
    setup({
      tiers: [
        { id: "t8", quantity: 8, priceCop: 300000, active: true },
        { id: "t6", quantity: 6, priceCop: 200000, active: false },
        { id: "t4", quantity: 4, priceCop: 160000, active: true },
      ],
    });
    fireEvent.click(screen.getByRole("radio", { name: /Paquete de 8 clases/ }));
    expect(screen.queryByRole("group", { name: "Paquetes de clases personalizadas" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("switch", { name: "Plan personalizado" }));

    expect(screen.getByText("$45.000 COP cada clase")).toBeInTheDocument();
    const bundles = within(screen.getByRole("group", { name: "Paquetes de clases personalizadas" })).getAllByRole("button");
    expect(bundles.map((button) => button.textContent)).toEqual([
      "4 clases personalizadas$160.000 COP · $40.000 cada clase · Ahorra $20.000",
      "8 clases personalizadas$300.000 COP · $37.500 cada clase · Ahorra $60.000",
    ]);
    fireEvent.click(bundles[1]);
    expect(screen.getByTestId("plan-quantity")).toHaveTextContent("8");
    expect(bundles[1]).toHaveAttribute("aria-pressed", "true");
    expect(total()).toHaveTextContent("$480.000 COP");
    fireEvent.click(screen.getByRole("button", { name: "Quitar una clase" }));
    expect(bundles[1]).toHaveAttribute("aria-pressed", "false");
  });

  it("sends the chosen package and quantity", async () => {
    const { submitAction } = setup();
    fireEvent.click(screen.getByRole("radio", { name: /Paquete de 12 clases/ }));
    fireEvent.click(screen.getByRole("switch", { name: "Plan personalizado" }));
    fireEvent.click(screen.getByRole("button", { name: "Agregar una clase" }));
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Continuar" })));
    expect(submitAction).toHaveBeenCalledWith({ packageId: P12, personalized: true, quantity: 2 });
  });

  it("asks for a package before sending", async () => {
    const { submitAction } = setup();
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Continuar" })));
    expect(submitAction).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent(PLAN_REQUIRED);
    expect(screen.getByRole("radiogroup", { name: "Paquete" })).toHaveAccessibleDescription(PLAN_REQUIRED);
  });

  it("shows the server failures", async () => {
    const { submitAction } = setup({ initial: { packageId: P8, personalizedQty: 0 } });
    expect(screen.getByRole("radio", { name: /Paquete de 8 clases/ })).toBeChecked();
    submitAction.mockResolvedValueOnce({ status: "error" });
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Continuar" })));
    expect(screen.getByRole("alert")).toHaveTextContent(PLAN_SERVER_ERROR);
    submitAction.mockResolvedValueOnce({ status: "unavailable" });
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Continuar" })));
    expect(screen.getByRole("alert")).toHaveTextContent(PLAN_UNAVAILABLE);
  });

  it("first login: no alert once saved, and busy until the next screen opens", async () => {
    const onSaved = vi.fn();
    setup({ initial: { packageId: P8, personalizedQty: 0 }, submitAction: redirectingAction, onSaved });
    const seen = alertsSeen();
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Continuar" })));
    expect(seen()).toEqual([]);
    expect(screen.getByRole("button", { name: "Continuar" })).toBeDisabled();
    expect(onSaved).not.toHaveBeenCalled();
  });

  it("without connection: the alert shows and she can try again", async () => {
    const submitAction = vi.fn().mockRejectedValue(new TypeError("Failed to fetch"));
    setup({ initial: { packageId: P8, personalizedQty: 0 }, submitAction });
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Continuar" })));
    expect(screen.getByRole("alert")).toHaveTextContent(PLAN_SERVER_ERROR);
    expect(screen.getByRole("button", { name: "Continuar" })).toBeEnabled();
  });

  it("keeps Atrás disabled without a previous step and calls it otherwise", () => {
    setup();
    expect(screen.getByRole("button", { name: "Atrás" })).toBeDisabled();
  });

  it("shows what is left of this month and the month from which the total applies (ADR-0037 L59)", () => {
    setup({
      packages: [
        {
          id: P8,
          name: "Paquete de 8 clases",
          ...LEVEL_2,
          priceCop: 180000,
          firstMonth: { period: "2031-01-01", classes: 5, amountCop: 112500, planFrom: "2031-02-01" },
        },
        { id: P12, name: "Paquete de 12 clases", ...LEVEL_2, priceCop: 240000 },
      ],
      month: "2031-01-01",
    });
    expect(screen.queryByTestId("plan-first-month")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("radio", { name: /Paquete de 8 clases/ }));
    expect(screen.getByTestId("plan-first-month")).toHaveTextContent("Este mes · 5 clases de enero$112.500 COP");
    expect(screen.getByText("Total del mes desde febrero")).toBeInTheDocument();
    expect(total()).toHaveTextContent("$180.000 COP");

    fireEvent.click(screen.getByRole("radio", { name: /Paquete de 12 clases/ }));
    expect(screen.queryByTestId("plan-first-month")).not.toBeInTheDocument();
    expect(screen.getByText("Total del mes")).toBeInTheDocument();
  });

  it("names the month she joined when it is an earlier one (ADR-0037 L64)", () => {
    setup({
      packages: [
        {
          id: P8,
          name: "Paquete de 8 clases",
          ...LEVEL_2,
          priceCop: 180000,
          firstMonth: { period: "2030-12-01", classes: 3, amountCop: 67500, planFrom: "2031-01-01" },
        },
      ],
      month: "2031-01-01",
    });
    fireEvent.click(screen.getByRole("radio", { name: /Paquete de 8 clases/ }));
    expect(screen.getByTestId("plan-first-month")).toHaveTextContent("Mes de ingreso · 3 clases de diciembre$67.500 COP");
    expect(screen.getByText("Total del mes desde enero")).toBeInTheDocument();
  });

  it("goes back when there is a previous step", () => {
    const onBack = vi.fn();
    setup({ onBack, heading: "h2" });
    expect(screen.getByRole("heading", { level: 2, name: "Elige tu plan" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Atrás" }));
    expect(onBack).toHaveBeenCalled();
  });
});
