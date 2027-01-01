import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import type { PlanSummary, PlanView } from "@/lib/plans/plan-summary";

import { AthletePlan, INACTIVE_NOTE, NO_CHOICE, NO_CHOICE_BADGE, NO_PACKAGE_THIS_MONTH, PACKAGE_LEAD } from "./athlete-plan";

const eight: PlanView = {
  packageId: "p8",
  personalizedQty: 0,
  effectiveMonth: "2026-10-01",
  name: "Paquete de 8 clases",
  active: true,
  training: { discipline: "Gimnasia artística", hasLevels: true, modality: "competitive", level: 2 },
  totalCop: 180000,
};
const twelve: PlanView = {
  ...eight,
  packageId: "p12",
  personalizedQty: 2,
  effectiveMonth: "2027-01-01",
  name: "Paquete de 12 clases",
  totalCop: 330000,
};
const none: PlanSummary = {
  month: "2026-12-01",
  current: null,
  monthTotalCop: null,
  nextTotalCop: null,
  charged: false,
  monthClasses: null,
  scheduled: null,
};

/** The rows as a person reads them, one text per line. */
function rows(plan: Partial<PlanSummary>) {
  const { unmount } = render(<AthletePlan plan={{ ...none, ...plan }} />);
  const card = within(screen.getByRole("region", { name: "Paquete" }));
  const texts = card
    .getAllByRole("listitem")
    .map((item) => [...item.querySelectorAll("p, div > span")].map((node) => node.textContent));
  unmount();
  return texts;
}

describe("AthletePlan (ADR-0013: the athlete chooses, the admin reads)", () => {
  it("makes clear that she has not chosen yet, and who chooses", () => {
    expect(rows({})).toEqual([["Este mes", NO_CHOICE_BADGE, NO_CHOICE]]);
    render(<AthletePlan plan={none} />);
    expect(screen.getByText(PACKAGE_LEAD)).toBeInTheDocument();
  });

  it("shows the package of the month, what it is for and what she was charged", () => {
    expect(rows({ current: eight, monthTotalCop: 175000, charged: true })).toEqual([
      ["Este mes", "Paquete de 8 clases", "Nivel 2 · Gimnasia artística"],
      ["Total del mes", "$175.000 COP"],
    ]);
  });

  it("does not call the price a total before there is a charge", () => {
    const [, price] = rows({ current: eight, monthTotalCop: 180000 });
    expect(price).toEqual(["Valor mensual", "$180.000 COP"]);
  });

  it("shows a scheduled change with its month, personalized classes and price", () => {
    const [, , change] = rows({ current: eight, monthTotalCop: 180000, charged: true, scheduled: twelve });
    expect(change).toEqual([
      "Cambio programado",
      "Aplica desde el 1 de enero",
      "Paquete de 12 clases",
      "Nivel 2 · Gimnasia artística · 2 clases personalizadas",
      "Valor mensual: $330.000 COP",
    ]);
  });

  it("does not call her first package a change when it starts next month", () => {
    const [month, chosen] = rows({ scheduled: twelve });
    expect(month).toEqual(["Este mes", NO_PACKAGE_THIS_MONTH]);
    expect(chosen.slice(0, 2)).toEqual(["Paquete elegido", "Aplica desde el 1 de enero"]);
  });

  it("names the classes of her first-month charge (ADR-0037 L59)", () => {
    const [month, total] = rows({ scheduled: twelve, monthClasses: 5, monthTotalCop: 60000, charged: true });
    expect(month).toEqual(["Este mes", "5 clases de diciembre"]);
    expect(total).toEqual(["Total del mes", "$60.000 COP"]);
  });

  it("says that a deactivated package stays with her (ADR-0013)", () => {
    const [current] = rows({ current: { ...eight, active: false }, monthTotalCop: 180000 });
    expect(current).toEqual([
      "Este mes",
      "Paquete de 8 clases· Inactivo",
      "Nivel 2 · Gimnasia artística",
      INACTIVE_NOTE,
    ]);
  });

  it("offers nothing to press: an admin cannot assign a package", () => {
    render(<AthletePlan plan={{ ...none, current: eight, scheduled: twelve }} />);
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.queryByRole("link")).toBeNull();
  });
});
