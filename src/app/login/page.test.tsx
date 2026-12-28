import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

// The page imports the login server action, whose modules are marked server-only.
vi.mock("server-only", () => ({}));

import LoginPage, { metadata } from "@/app/login/page";

const WHATSAPP = "https://wa.me/573232940600";

describe("login page (S10)", () => {
  it("is not indexable", () => {
    expect(metadata.robots).toMatchObject({ index: false });
  });

  it("has a single h1 with the design headline", () => {
    render(<LoginPage />);
    const headings = screen.getAllByRole("heading", { level: 1 });
    expect(headings).toHaveLength(1);
    expect(headings[0]).toHaveTextContent(/^Bienvenida de vuelta$/);
  });

  it("shows the approved subtitles for mobile/tablet and desktop", () => {
    render(<LoginPage />);
    expect(
      screen.getByText("Entra con el usuario que te dio la academia."),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Entra con el usuario que te dio la academia para revisar tu plan, tus pagos y tus torneos.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(/correo/i)).toBeNull();
  });

  it("links back to the landing from the mobile arrow and the tablet/desktop link", () => {
    render(<LoginPage />);
    const back = screen.getAllByRole("link", { name: "Volver al inicio" });
    expect(back).toHaveLength(2);
    for (const link of back) expect(link).toHaveAttribute("href", "/");
    expect(back.map((link) => link.textContent)).toEqual(["←", "Volver al inicio"]);
    expect(screen.getByText("Iniciar sesión")).toBeInTheDocument();
  });

  it("offers access help through the academy WhatsApp", () => {
    render(<LoginPage />);
    expect(screen.getByText(/¿Aún no tienes acceso\?/)).toBeInTheDocument();
    const help = screen.getByRole("link", { name: /Escríbenos por WhatsApp/ });
    expect(help).toHaveAttribute("href", WHATSAPP);
    expect(help).toHaveAttribute("target", "_blank");
  });

  it("renders the login form", () => {
    render(<LoginPage />);
    expect(screen.getByLabelText("Usuario")).toBeInTheDocument();
    expect(screen.getByLabelText("Contraseña")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Ingresar" })).toBeInTheDocument();
  });
});
