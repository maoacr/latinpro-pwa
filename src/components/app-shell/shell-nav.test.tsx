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

  it("coach: Deportistas stays current on the profile of an athlete", () => {
    mocks.pathname = "/entrenador/deportistas/6f1c2a4e-8b3d-4c5e-9f7a-1b2c3d4e5f60";
    render(<RailNav role="coach" />);
    const { nav } = railItems();

    const athletes = within(nav).getByRole("link", { name: "Deportistas" });
    expect(athletes).toHaveAttribute("href", "/entrenador/deportistas");
    expect(athletes).toHaveAttribute("aria-current", "page");
    expect(athletes).toHaveClass("bg-primary/30");
  });

  it("Documentos is a link that is current on its screen", () => {
    mocks.pathname = "/admin/documentos";
    render(<RailNav role="admin" />);
    const { nav } = railItems();

    const documents = within(nav).getByRole("link", { name: "Documentos" });
    expect(documents).toHaveAttribute("href", "/admin/documentos");
    expect(documents).toHaveAttribute("aria-current", "page");
    expect(within(nav).getByRole("link", { name: "Asistencia" })).not.toHaveAttribute("aria-current");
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
 * Mobile bottom bar. Every role follows its "Admin | Entrenador | Deportista · movil · *"
 * artboards (owner decisions L53, L55): bar inset 16 px with 0 × 8 px padding and items
 * spaced around, 22 px icon over a 12 px label, the current item as the blue-filled pill
 * (primary 30 %, white).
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

  it("admin: Más links to the 'Más' list and is the current pill there", () => {
    mocks.pathname = "/admin/mas";
    render(<BottomNav role="admin" />);
    const { nav } = bar();

    const mas = within(nav).getByRole("link", { name: "Más" });
    expect(mas).toHaveAttribute("href", "/admin/mas");
    expect(mas).toHaveAttribute("aria-current", "page");
    expect(mas).toHaveClass("bg-primary/30", "text-primary-foreground");
    expect(within(nav).getByRole("link", { name: "Inicio" })).not.toHaveAttribute(
      "aria-current",
    );
  });

  it("coach: the 'Entrenador · movil · *' bar (blue pill, 12 px labels, no Pagos)", () => {
    mocks.pathname = "/entrenador";
    render(<BottomNav role="coach" />);
    const { nav, items } = bar();

    expect(nav).toHaveClass("inset-x-4", "bottom-4", "px-2", "md:hidden");
    expect(within(nav).getByRole("list")).toHaveClass("justify-around");
    expect(items.map((item) => item.textContent)).toEqual([
      "Inicio",
      "Asistencia",
      "Deportistas",
      "Agenda",
    ]);
    for (const item of items) {
      expect(item.querySelector("svg")).toHaveClass("size-5.5");
      expect(within(item).getByText(item.textContent ?? "")).toHaveClass("text-xs");
    }
    const inicio = within(nav).getByRole("link", { name: "Inicio" });
    expect(inicio).toHaveAttribute("href", "/entrenador");
    expect(inicio).toHaveAttribute("aria-current", "page");
    expect(inicio).toHaveClass("p-2", "rounded-[1rem]", "bg-primary/30", "text-primary-foreground");
    expect(inicio).not.toHaveClass("text-accent");
    expect(nav).not.toHaveTextContent("Pagos");
  });

  it("athlete: the 'Deportista · movil · *' bar with Torneos disabled as Próximamente", () => {
    mocks.pathname = "/deportista";
    render(<BottomNav role="athlete" />);
    const { nav, items } = bar();

    expect(nav).toHaveClass("inset-x-4", "bottom-4", "px-2");
    expect(items.map((item) => item.textContent)).toEqual([
      "Inicio",
      "Mis clases",
      "Pagos",
      "Mi plan",
      "TorneosPróximamente",
    ]);
    const inicio = within(nav).getByRole("link", { name: "Inicio" });
    expect(inicio).toHaveAttribute("aria-current", "page");
    expect(inicio).toHaveClass("bg-primary/30", "text-primary-foreground");
    const torneos = within(nav).getByRole("link", { name: "Torneos, Próximamente" });
    expect(torneos).toHaveAttribute("aria-disabled", "true");
    expect(torneos).not.toHaveAttribute("href");
    expect(torneos).toHaveClass("p-2", "opacity-40");
    expect(within(torneos).getByText("Próximamente")).toHaveClass(
      "text-[0.625rem]",
      "font-medium",
      "text-muted-foreground",
    );
  });
});

describe("ShellTitle", () => {
  it("the 28 px / 1.1 title of the '· movil · *' artboards, 36 px from tablet up", () => {
    mocks.pathname = "/admin/deportistas";
    render(<ShellTitle role="admin" />);
    const title = screen.getByRole("heading", { level: 1, name: "Deportistas" });
    expect(title).toHaveClass("text-[1.75rem]", "leading-[1.1]", "md:text-[2.25rem]");
  });

  it("coach: 'Hoy', with the same style as admin", () => {
    mocks.pathname = "/entrenador";
    render(<ShellTitle role="coach" />);
    const title = screen.getByRole("heading", { level: 1, name: "Hoy" });
    expect(title).toHaveClass("text-[1.75rem]", "leading-[1.1]", "md:text-[2.25rem]");
  });

  it("admin: 'Más' on the 'Más' list", () => {
    mocks.pathname = "/admin/mas";
    render(<ShellTitle role="admin" />);
    expect(screen.getByRole("heading", { level: 1, name: "Más" })).toBeVisible();
  });
});
