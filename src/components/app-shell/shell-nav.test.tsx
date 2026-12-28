import { render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ pathname: "/" }));
vi.mock("next/navigation", () => ({ usePathname: () => mocks.pathname }));

import { BottomNav, RailNav, ShellTitle } from "./shell-nav";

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

/*
 * Mobile bottom bar. Admin follows the "Admin · movil · *" artboards (owner decision
 * L53): bar inset 16 px with 0 × 8 px padding and items spaced around, 22 px icon over a
 * 12 px label, the current item as the blue-filled pill (primary 30 %, white). Coach and
 * athlete keep the "Estructura movil …" bar (cyan current item).
 */
describe("BottomNav", () => {
  beforeEach(() => {
    mocks.pathname = "/";
  });

  function bar() {
    const nav = screen.getByRole("navigation", { name: "Navegación principal" });
    return { nav, items: within(nav).getAllByRole("listitem") };
  }

  it("admin: Inicio, Deportistas, Pagos, Horarios and Más with Inicio as the current pill", () => {
    mocks.pathname = "/admin";
    render(<BottomNav role="admin" />);
    const { nav, items } = bar();

    expect(nav).toHaveClass("inset-x-4", "bottom-4", "px-2", "md:hidden");
    expect(within(nav).getByRole("list")).toHaveClass("justify-around");
    expect(items.map((item) => item.textContent)).toEqual([
      "Inicio",
      "Deportistas",
      "Pagos",
      "Horarios",
      "Más",
    ]);
    for (const item of items) {
      expect(item.querySelectorAll("svg")).toHaveLength(1);
      expect(item.querySelector("svg")).toHaveClass("size-5.5");
      expect(within(item).getByText(item.textContent ?? "")).toHaveClass("text-xs");
    }
    const inicio = within(nav).getByRole("link", { name: "Inicio" });
    expect(inicio).toHaveAttribute("href", "/admin");
    expect(inicio).toHaveAttribute("aria-current", "page");
    expect(inicio).toHaveClass("p-2", "rounded-[1rem]", "bg-primary/30", "text-primary-foreground");
    expect(inicio).not.toHaveClass("text-accent");
    const mas = within(nav).getByRole("link", { name: "Más" });
    expect(mas).not.toHaveAttribute("aria-current");
    expect(mas).not.toHaveClass("bg-primary/30");
  });

  it("admin: Deportistas is the current pill on its nested pages", () => {
    mocks.pathname = "/admin/deportistas/nueva";
    render(<BottomNav role="admin" />);
    const { nav } = bar();

    const deportistas = within(nav).getByRole("link", { name: "Deportistas" });
    expect(deportistas).toHaveAttribute("href", "/admin/deportistas");
    expect(deportistas).toHaveAttribute("aria-current", "page");
    expect(deportistas).toHaveClass("bg-primary/30");
    expect(within(nav).getByRole("link", { name: "Inicio" })).not.toHaveAttribute(
      "aria-current",
    );
  });

  it("coach keeps the 'Estructura movil entrenador' bar (cyan current item, 11 px labels)", () => {
    mocks.pathname = "/entrenador";
    render(<BottomNav role="coach" />);
    const { nav, items } = bar();

    expect(nav).toHaveClass("inset-x-3.5", "bottom-3.5", "p-2");
    expect(items.map((item) => item.textContent)).toEqual([
      "Inicio",
      "Asistencia",
      "Deportistas",
      "Agenda",
    ]);
    const inicio = within(nav).getByRole("link", { name: "Inicio" });
    expect(inicio).toHaveAttribute("aria-current", "page");
    expect(inicio).toHaveClass("text-accent");
    expect(inicio).not.toHaveClass("bg-primary/30");
    expect(within(inicio).getByText("Inicio")).toHaveClass("text-[0.6875rem]");
  });
});

describe("ShellTitle", () => {
  it("admin: the 28 px / 1.1 title of 'Admin · movil · *', 36 px from tablet up", () => {
    mocks.pathname = "/admin/deportistas";
    render(<ShellTitle role="admin" variant="board" />);
    const title = screen.getByRole("heading", { level: 1, name: "Deportistas" });
    expect(title).toHaveClass("text-[1.75rem]", "leading-[1.1]", "md:text-[2.25rem]");
  });

  it("coach keeps the rail title (28 px header title on mobile, 36 px from tablet up)", () => {
    mocks.pathname = "/entrenador";
    render(<ShellTitle role="coach" variant="rail" />);
    const title = screen.getByRole("heading", { level: 1, name: "Inicio" });
    expect(title).toHaveClass("text-[1.75rem]", "leading-none", "md:text-[2.25rem]");
  });
});
