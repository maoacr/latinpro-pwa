import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { MyPlan, type MyPlanProps, type MyPlanView } from "./my-plan";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

const plan: MyPlanView = {
  packageId: "6f1c2a4e-8b3d-4c5e-9f7a-1b2c3d4e5f60",
  personalizedQty: 0,
  effectiveMonth: "2031-02-01",
  name: "Paquete de 8 clases",
  training: { discipline: "Gimnasia artística", hasLevels: true, modality: "competitive", level: 2 },
  totalCop: 180000,
};

function setup(props: Partial<MyPlanProps> = {}) {
  render(
    <MyPlan
      month="2031-01-01"
      current={null}
      monthTotalCop={null}
      nextTotalCop={null}
      monthClasses={null}
      scheduled={plan}
      packages={[]}
      unitPriceCop={45000}
      tiers={[]}
      changeAction={vi.fn()}
      cancelAction={vi.fn()}
      {...props}
    />,
  );
  return within(screen.getByRole("region", { name: "Plan de este mes" }));
}

describe("MyPlan, first plan that starts next month", () => {
  it("names the classes of her first-month charge and its total (ADR-0037 L59)", () => {
    const thisMonth = setup({ monthClasses: 5, monthTotalCop: 112500 });
    expect(thisMonth.getByText("5 clases de enero")).toBeInTheDocument();
    expect(thisMonth.getByText("$112.500 COP")).toBeInTheDocument();
    expect(screen.getByText("Aplica desde el 1 de febrero")).toBeInTheDocument();
  });

  it("says there is no plan this month without a charge", () => {
    expect(setup().getByText("Sin plan este mes")).toBeInTheDocument();
  });
});

describe("MyPlan, a price that changed after this month was charged (L93)", () => {
  const value = (nextTotalCop: number | null) => {
    render(
      <MyPlan
        month="2031-01-01"
        current={plan}
        monthTotalCop={340000}
        nextTotalCop={nextTotalCop}
        monthClasses={null}
        scheduled={null}
        packages={[]}
        unitPriceCop={45000}
        tiers={[]}
        changeAction={vi.fn()}
        cancelAction={vi.fn()}
      />,
    );
    return screen.getByRole("region", { name: "Valor mensual" });
  };

  it("keeps what she owes and says what she pays from the next month on", () => {
    const region = value(360000);
    expect(region).toHaveTextContent("$340.000 COP");
    expect(region).toHaveTextContent("Desde el 1 de febrero: $360.000 COP");
  });

  it("says nothing else when it stays the same", () => {
    expect(value(null)).not.toHaveTextContent("Desde");
  });
});
