import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { Badge } from "@/components/ui/badge";

describe("Badge", () => {
  it("award variant uses the award tokens", () => {
    render(<Badge variant="award">Medalla</Badge>);
    expect(screen.getByText("Medalla")).toHaveClass(
      "bg-award",
      "text-award-foreground",
    );
  });

  it("muted variant uses the muted tokens", () => {
    render(<Badge variant="muted">Inactiva</Badge>);
    expect(screen.getByText("Inactiva")).toHaveClass(
      "bg-muted",
      "text-muted-foreground",
    );
  });

  it("destructive variant is a solid destructive fill", () => {
    render(<Badge variant="destructive">Vencida</Badge>);
    expect(screen.getByText("Vencida")).toHaveClass(
      "bg-destructive",
      "text-destructive-foreground",
    );
  });
});
