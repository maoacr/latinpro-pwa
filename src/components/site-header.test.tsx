import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { SiteHeader } from "@/components/site-header";

describe("SiteHeader", () => {
  it("renders the academy name and an 'Ingresar' link to /login inside the navigation", () => {
    render(<SiteHeader />);

    expect(screen.getByRole("banner")).toHaveTextContent("LatinPro");

    const nav = screen.getByRole("navigation");
    const login = screen.getByRole("link", { name: "Ingresar" });

    expect(nav).toContainElement(login);
    expect(login).toHaveAttribute("href", "/login");
  });
});
