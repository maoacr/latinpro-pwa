import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { SiteHeader } from "@/components/site-header";

describe("SiteHeader", () => {
  it("renders the academy logo linking home and an 'Ingresar' link to /login inside the navigation", () => {
    render(<SiteHeader />);

    const banner = screen.getByRole("banner");
    expect(
      screen.getByRole("link", { name: "Latin Pro" }),
    ).toHaveAttribute("href", "/");
    expect(banner).toContainElement(screen.getByAltText("Latin Pro"));

    const nav = screen.getByRole("navigation", { name: "Principal" });
    const login = screen.getByRole("link", { name: "Ingresar" });

    expect(nav).toContainElement(login);
    expect(login).toHaveAttribute("href", "/login");
  });

  it("links Historia, Programas and Familias to the landing sections", () => {
    render(<SiteHeader />);
    expect(screen.getByRole("link", { name: "Historia" })).toHaveAttribute(
      "href",
      "/#historia",
    );
    expect(screen.getByRole("link", { name: "Programas" })).toHaveAttribute(
      "href",
      "/#programas",
    );
    expect(screen.getByRole("link", { name: "Familias" })).toHaveAttribute(
      "href",
      "/#familias",
    );
  });

  it("has a mobile menu button that toggles aria-expanded and closes with Escape", () => {
    render(<SiteHeader />);
    const toggle = screen.getByRole("button", { name: "Menú" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(toggle).toHaveAttribute("aria-controls");

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");

    fireEvent.keyDown(document, { key: "Escape" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
  });
});
