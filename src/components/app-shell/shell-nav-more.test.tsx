import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ pathname: "/" }));
vi.mock("next/navigation", () => ({ usePathname: () => mocks.pathname }));

/*
 * On the "Admin · movil · entrenadores | paquetes | documentos | asistencia | …"
 * artboards the current section is not in the bottom bar, so "Más" is the current pill.
 * The admin sections outside the bar have no screen yet, so this simulates one with a
 * destination (Entrenadores) to check the rule.
 */
vi.mock("./nav-config", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./nav-config")>();
  return {
    ...actual,
    NAV_ITEMS: {
      ...actual.NAV_ITEMS,
      admin: actual.NAV_ITEMS.admin.map((item) =>
        item.label === "Entrenadores" ? { ...item, href: "/admin/entrenadores" } : item,
      ),
    },
  };
});

import { BottomNav } from "./shell-nav";

describe("BottomNav · Más (admin)", () => {
  it("is the current pill on an admin section outside the bar", () => {
    mocks.pathname = "/admin/entrenadores";
    render(<BottomNav role="admin" />);
    const nav = screen.getByRole("navigation", { name: "Navegación principal" });

    const mas = within(nav).getByRole("link", { name: "Más" });
    expect(mas).toHaveAttribute("aria-current", "page");
    expect(mas).toHaveClass("bg-primary/30", "text-primary-foreground");
    for (const label of ["Inicio", "Deportistas", "Pagos", "Horarios"]) {
      expect(within(nav).getByRole("link", { name: label })).not.toHaveAttribute("aria-current");
    }
  });

  it("is not current on a section of the bar", () => {
    mocks.pathname = "/admin/deportistas";
    render(<BottomNav role="admin" />);
    const nav = screen.getByRole("navigation", { name: "Navegación principal" });

    expect(within(nav).getByRole("link", { name: "Más" })).not.toHaveAttribute("aria-current");
  });
});
