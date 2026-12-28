import { render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ pathname: "/" }));
vi.mock("next/navigation", () => ({ usePathname: () => mocks.pathname }));

import { RailNav } from "./shell-nav";

/*
 * Side rail of the "Admin/Entrenador/Deportista · tablet|escritorio · *" artboards (S5):
 * labeled items (icon over label on tablet, icon + label on desktop), the current item
 * as a blue-filled pill, Torneos disabled as "Próximamente", coach without Pagos.
 */

function railItems() {
  const nav = screen.getByRole("navigation", { name: "Navegación principal" });
  return { nav, items: within(nav).getAllByRole("listitem") };
}

describe("RailNav", () => {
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

  it("admin: the compact rail shows all 10 items, each with its icon and visible label", () => {
    mocks.pathname = "/admin";
    render(<RailNav role="admin" />);
    const { nav, items } = railItems();

    const expected = [
      "Inicio",
      "Deportistas",
      "Pagos",
      "Horarios",
      "Entrenadores",
      "Paquetes",
      "Personalizados",
      "Documentos",
      "Asistencia",
      "Configuración",
    ];
    expect(items.map((item) => item.textContent)).toEqual(expected);
    for (const [index, item] of items.entries()) {
      expect(item.querySelectorAll("svg")).toHaveLength(1);
      const label = within(item).getByText(expected[index]);
      expect(label).toBeVisible();
      expect(label).not.toHaveClass("sr-only");
    }
    expect(nav).not.toHaveTextContent("Más");
    const inicio = within(nav).getByRole("link", { name: "Inicio" });
    expect(inicio).toHaveAttribute("href", "/admin");
    expect(inicio).toHaveAttribute("aria-current", "page");
    expect(inicio).toHaveClass("bg-primary/30", "text-primary-foreground");
  });

  it("admin: Deportistas stays current on its nested pages", () => {
    mocks.pathname = "/admin/deportistas/nueva";
    render(<RailNav role="admin" />);
    const { nav } = railItems();

    expect(within(nav).getByRole("link", { name: "Deportistas" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(within(nav).getByRole("link", { name: "Inicio" })).not.toHaveAttribute(
      "aria-current",
    );
  });

  it("offers no role switching", () => {
    mocks.pathname = "/entrenador";
    render(<RailNav role="coach" />);
    expect(document.body.textContent).not.toMatch(/rol/i);
  });
});
