import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ replace: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: mocks.replace }) }));

import { MoreList } from "./more-list";

/** Simulates the viewport: `wide` = md and up (48rem). */
function mockViewport(wide: boolean) {
  const listeners = new Set<() => void>();
  const query = {
    matches: wide,
    addEventListener: (_: string, listener: () => void) => listeners.add(listener),
    removeEventListener: (_: string, listener: () => void) => listeners.delete(listener),
  };
  window.matchMedia = vi.fn(() => query as unknown as MediaQueryList);
  return {
    resize(next: boolean) {
      query.matches = next;
      for (const listener of listeners) listener();
    },
  };
}

function setup() {
  const logout = vi.fn(async () => {});
  render(<MoreList logoutAction={logout} />);
  return { logout };
}

/*
 * Admin "Más" list of the "Estructura movil mas" artboard (owner decision L55): a glass
 * card of 60 px rows (22 px icon, 16 px label, chevron), the destinations without a
 * screen yet shown as designed but inactive, and "Cerrar sesión" in the danger color
 * opening the designed confirmation.
 */
describe("MoreList", () => {
  beforeEach(() => {
    mocks.replace.mockReset();
    mockViewport(false);
  });
  afterEach(() => {
    // jsdom has no matchMedia of its own.
    Reflect.deleteProperty(window, "matchMedia");
  });

  it("shows the designed rows in order, each with its icon and chevron", () => {
    setup();
    const list = screen.getByRole("list", { name: "Más" });
    const rows = within(list).getAllByRole("listitem");

    expect(rows.map((row) => row.textContent)).toEqual([
      "Entrenadores",
      "Paquetes",
      "Personalizados",
      "Documentos",
      "Asistencia",
      "Configuración",
      "Mi cuenta",
      "Cerrar sesión",
    ]);
    for (const row of rows.slice(0, 7)) {
      expect(row.querySelectorAll("svg")).toHaveLength(2);
      expect(row.firstElementChild).toHaveClass("h-15", "px-4", "gap-3.5", "text-base");
      expect(row.firstElementChild).toHaveClass("border-b", "border-primary-foreground/8");
    }
    expect(list.parentElement).toHaveClass("rounded-[1.5rem]", "overflow-hidden", "md:hidden");
  });

  it("links Configuración to the settings screen (P4c)", () => {
    setup();
    expect(screen.getByRole("link", { name: "Configuración" })).toHaveAttribute("href", "/admin/configuracion");
  });

  it("destinations without a screen yet are inactive (no link, aria-disabled)", () => {
    setup();
    for (const label of ["Mi cuenta"]) {
      const row = screen.getByRole("link", { name: label });
      expect(row).toHaveAttribute("aria-disabled", "true");
      expect(row).not.toHaveAttribute("href");
    }
  });

  it.each([
    ["Entrenadores", "/admin/entrenadores"],
    ["Paquetes", "/admin/paquetes"],
    ["Documentos", "/admin/documentos"],
    ["Asistencia", "/admin/asistencia"],
  ])("'%s' is a real link now that the screen exists", (label, href) => {
    setup();
    const row = screen.getByRole("link", { name: label });
    expect(row).toHaveAttribute("href", href);
    expect(row).not.toHaveAttribute("aria-disabled");
  });

  it("'Cerrar sesión' (danger color, no chevron) opens the designed confirmation", async () => {
    const { logout } = setup();
    const button = screen.getByRole("button", { name: "Cerrar sesión" });
    expect(button.querySelectorAll("svg")).toHaveLength(1);
    expect(button).not.toHaveClass("border-b");
    expect(button.className).toContain("var(--destructive-text)");

    fireEvent.click(button);
    const confirm = await screen.findByRole("alertdialog", { name: "¿Cerrar sesión?" });
    expect(confirm).toHaveTextContent(
      "Tendrás que volver a ingresar con tu usuario para ver tu información.",
    );
    fireEvent.click(within(confirm).getByRole("button", { name: "Cancelar" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(logout).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Cerrar sesión" }));
    const again = await screen.findByRole("alertdialog");
    fireEvent.click(within(again).getByRole("button", { name: "Cerrar sesión" }));
    await waitFor(() => expect(logout).toHaveBeenCalledTimes(1));
  });

  it("stays on mobile and goes to /admin from tablet up (the rail has no 'Más')", () => {
    const viewport = mockViewport(false);
    setup();
    expect(mocks.replace).not.toHaveBeenCalled();

    viewport.resize(true);
    expect(mocks.replace).toHaveBeenCalledWith("/admin");
  });

  it("goes to /admin right away when opened on a tablet or desktop", () => {
    mockViewport(true);
    setup();
    expect(mocks.replace).toHaveBeenCalledWith("/admin");
  });
});
