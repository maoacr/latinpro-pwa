import { render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ pathname: "/" }));
vi.mock("next/navigation", () => ({ usePathname: () => mocks.pathname }));

import { RailNav } from "./shell-nav";

/*
 * Side rail of the "Entrenador/Deportista · tablet|escritorio · inicio" artboards (S5):
 * labeled items (icon over label on tablet, icon + label on desktop), the current item
 * as a blue-filled pill, Torneos disabled as "Próximamente", coach without Pagos.
 */

function railItems() {
  const nav = screen.getByRole("navigation", { name: "Navegación principal" });
  return { nav, items: within(nav).getAllByRole("listitem") };
}

describe("RailNav (S5)", () => {
  beforeEach(() => {
    mocks.pathname = "/";
  });

  it("athlete: labeled items in the designed order with Inicio as the current pill", () => {
    mocks.pathname = "/deportista";
    render(<RailNav role="athlete" />);
    const { nav, items } = railItems();

    expect(items.map((item) => item.textContent)).toEqual([
      "Inicio",
      "Mis clases",
      "Pagos",
      "Mi plan",
      "TorneosPróximamente",
    ]);
    const inicio = within(nav).getByRole("link", { name: "Inicio" });
    expect(inicio).toHaveAttribute("href", "/deportista");
    expect(inicio).toHaveAttribute("aria-current", "page");
    expect(inicio).toHaveClass("bg-primary/30", "text-primary-foreground");
  });

  it("athlete: Torneos is disabled and marked Próximamente", () => {
    mocks.pathname = "/deportista";
    render(<RailNav role="athlete" />);
    const { nav } = railItems();

    const torneos = within(nav).getByRole("link", { name: "Torneos, Próximamente" });
    expect(torneos).toHaveAttribute("aria-disabled", "true");
    expect(torneos).not.toHaveAttribute("href");
    expect(torneos).toHaveClass("opacity-40");
    expect(within(torneos).getByText("Próximamente")).toBeVisible();
  });

  it("coach: Inicio, Asistencia, Deportistas, Agenda and no Pagos", () => {
    mocks.pathname = "/entrenador";
    render(<RailNav role="coach" />);
    const { nav, items } = railItems();

    expect(items.map((item) => item.textContent)).toEqual([
      "Inicio",
      "Asistencia",
      "Deportistas",
      "Agenda",
    ]);
    expect(nav).not.toHaveTextContent("Pagos");
    expect(within(nav).getByRole("link", { name: "Inicio" })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });

  it("items without a screen yet are not links and not current", () => {
    mocks.pathname = "/entrenador";
    render(<RailNav role="coach" />);
    const { nav } = railItems();

    const agenda = within(nav).getByRole("link", { name: "Agenda" });
    expect(agenda).toHaveAttribute("aria-disabled", "true");
    expect(agenda).not.toHaveAttribute("aria-current");
    expect(agenda).not.toHaveClass("bg-primary/30");
  });

  it("offers no role switching", () => {
    mocks.pathname = "/entrenador";
    render(<RailNav role="coach" />);
    expect(document.body.textContent).not.toMatch(/rol/i);
  });
});
