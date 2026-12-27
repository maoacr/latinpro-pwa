import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { Button } from "@/components/ui/button";

describe("Button", () => {
  it("is enabled and not busy by default", () => {
    render(<Button>Guardar</Button>);
    const button = screen.getByRole("button", { name: "Guardar" });

    expect(button).toBeEnabled();
    expect(button).not.toHaveAttribute("aria-busy");
    expect(button).toHaveClass("bg-primary", "text-primary-foreground");
  });

  it("loading state sets aria-busy, disables the button and keeps its label", () => {
    render(<Button loading>Guardando…</Button>);
    const button = screen.getByRole("button", { name: "Guardando…" });

    expect(button).toHaveAttribute("aria-busy", "true");
    expect(button).toBeDisabled();
    expect(button.querySelector("[data-slot=button-spinner]")).not.toBeNull();
  });

  it("award variant uses the award color tokens", () => {
    render(<Button variant="award">Reservar clase</Button>);
    expect(screen.getByRole("button", { name: "Reservar clase" })).toHaveClass(
      "bg-award",
      "text-award-foreground",
    );
  });

  it("link variant uses the accessible primary-text color", () => {
    render(
      <Button variant="link" asChild>
        <a href="/calendario">Ver calendario</a>
      </Button>,
    );
    expect(screen.getByRole("link", { name: "Ver calendario" })).toHaveClass(
      "text-primary-text",
    );
  });

  it("destructive variant is a solid destructive fill", () => {
    render(<Button variant="destructive">Eliminar</Button>);
    expect(screen.getByRole("button", { name: "Eliminar" })).toHaveClass(
      "bg-destructive",
      "text-destructive-foreground",
    );
  });
});
