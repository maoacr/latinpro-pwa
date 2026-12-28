import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import SessionExpiredPage, { metadata } from "@/app/sesion-expirada/page";

describe("session expired page (Sistema expired artboards, S4)", () => {
  it("is not indexable", () => {
    expect(metadata.robots).toMatchObject({ index: false });
  });

  it("shows the designed copy and an 'Ingresar' link to /login", () => {
    render(<SessionExpiredPage />);
    expect(
      screen.getByRole("heading", { level: 1, name: "Tu sesión expiró" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Por seguridad, vuelve a ingresar para continuar."),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ingresar" })).toHaveAttribute("href", "/login");
  });
});
