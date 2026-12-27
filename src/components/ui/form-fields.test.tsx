import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

describe("form fields", () => {
  it("Input is labeled and uses the input border token (ADR-0031)", () => {
    render(
      <>
        <Label htmlFor="nombre">Nombre de la deportista</Label>
        <Input id="nombre" placeholder="Nombre completo" />
      </>,
    );
    const input = screen.getByRole("textbox", {
      name: "Nombre de la deportista",
    });
    expect(input).toHaveClass("border-input", "bg-background");
  });

  it("Textarea uses the input border token", () => {
    render(<Textarea aria-label="Observaciones" />);
    expect(screen.getByRole("textbox", { name: "Observaciones" })).toHaveClass(
      "border-input",
    );
  });
});
