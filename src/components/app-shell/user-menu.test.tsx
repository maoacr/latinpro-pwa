import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { UserMenu } from "./user-menu";

function setup() {
  const logout = vi.fn(async () => {});
  render(<UserMenu name="Ana Prueba" username="anaprueba" logoutAction={logout} />);
  return { logout };
}

describe("UserMenu (Menú + Cerrar sesión artboards, S4)", () => {
  it("shows a 'Menú de usuario' button that opens the menu with name and username (never an email)", async () => {
    setup();
    const trigger = screen.getByRole("button", { name: "Menú de usuario" });
    expect(screen.queryByRole("dialog")).toBeNull();

    fireEvent.click(trigger);
    const menu = await screen.findByRole("dialog", { name: "Menú de usuario" });
    expect(within(menu).getByText("Ana Prueba")).toBeVisible();
    expect(within(menu).getByText("anaprueba")).toBeVisible();
    expect(menu.textContent).not.toMatch(/@|correo/i);
    expect(within(menu).getByRole("button", { name: "Mi cuenta" })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
    expect(within(menu).getByRole("button", { name: "Cerrar sesión" })).toBeVisible();
  });

  it("links to 'Mi cuenta' for the roles that have it (ADR-0035)", async () => {
    render(<UserMenu name="Ana Prueba" username="anaprueba" logoutAction={vi.fn()} accountHref="/deportista/mi-cuenta" />);
    fireEvent.click(screen.getByRole("button", { name: "Menú de usuario" }));
    const link = await screen.findByRole("link", { name: "Mi cuenta" });
    expect(link).toHaveAttribute("href", "/deportista/mi-cuenta");
    // jsdom does not navigate; only the click handler of the menu matters here.
    link.addEventListener("click", (event) => event.preventDefault());
    fireEvent.click(link);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("links to 'Mis documentos' for who has something to deliver (ADR-0033)", async () => {
    render(<UserMenu name="Ana Prueba" username="anaprueba" logoutAction={vi.fn()} documentsHref="/entrenador/documentos" />);
    fireEvent.click(screen.getByRole("button", { name: "Menú de usuario" }));
    expect(await screen.findByRole("link", { name: "Mis documentos" })).toHaveAttribute("href", "/entrenador/documentos");
  });

  it("asks for confirmation with the designed copy (usuario instead of correo)", async () => {
    setup();
    fireEvent.click(screen.getByRole("button", { name: "Menú de usuario" }));
    fireEvent.click(await screen.findByRole("button", { name: "Cerrar sesión" }));

    const confirm = await screen.findByRole("alertdialog", { name: "¿Cerrar sesión?" });
    expect(confirm).toHaveTextContent(
      "Tendrás que volver a ingresar con tu usuario para ver tu información.",
    );
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(within(confirm).getByRole("button", { name: "Cancelar" })).toBeVisible();
    expect(within(confirm).getByRole("button", { name: "Cerrar sesión" })).toHaveAttribute(
      "type",
      "submit",
    );
  });

  it("'Cancelar' closes the confirmation without signing out", async () => {
    const { logout } = setup();
    fireEvent.click(screen.getByRole("button", { name: "Menú de usuario" }));
    fireEvent.click(await screen.findByRole("button", { name: "Cerrar sesión" }));
    const confirm = await screen.findByRole("alertdialog");
    fireEvent.click(within(confirm).getByRole("button", { name: "Cancelar" }));

    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(logout).not.toHaveBeenCalled();
  });

  it("confirming submits the logout action", async () => {
    const { logout } = setup();
    fireEvent.click(screen.getByRole("button", { name: "Menú de usuario" }));
    fireEvent.click(await screen.findByRole("button", { name: "Cerrar sesión" }));
    const confirm = await screen.findByRole("alertdialog");
    fireEvent.click(within(confirm).getByRole("button", { name: "Cerrar sesión" }));

    await waitFor(() => expect(logout).toHaveBeenCalledTimes(1));
  });
});
