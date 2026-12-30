import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import type { CoachListItem } from "@/lib/coaches/list";

import { CoachList, coachMeta } from "./coach-list";

const coach = (override: Partial<CoachListItem> = {}): CoachListItem => ({
  id: "1",
  name: "Laura Pérez",
  status: "active",
  disciplines: ["Gimnasia artística"],
  groupCount: 3,
  initials: "LP",
  photoUrl: null,
  ...override,
});

describe("CoachList ('Admin · … · entrenadores')", () => {
  it("shows each coach with discipline, groups and status", () => {
    render(<CoachList coaches={[coach(), coach({ id: "2", name: "Ana Moreno", status: "inactive", disciplines: [], groupCount: 0, initials: "AM" })]} />);
    const rows = within(screen.getByRole("region", { name: "Lista de entrenadores" })).getAllByRole("listitem");
    expect(rows.map((row) => row.textContent)).toEqual([
      "LPLaura PérezGimnasia artística · 3 grupos · ActivoEditar",
      "AMAna Moreno0 grupos · InactivoEditar",
    ]);
    expect(screen.getByRole("link", { name: "Nuevo entrenador" })).toHaveAttribute(
      "href",
      "/admin/entrenadores/nuevo",
    );
  });

  it("shows her photo in the circle, and a link to edit her", () => {
    const { container } = render(<CoachList coaches={[coach({ photoUrl: "https://storage.test/laura" })]} />);
    expect(container.querySelector("img")).toHaveAttribute("src", "https://storage.test/laura");
    expect(screen.getByRole("link", { name: "Editar a Laura Pérez" })).toHaveAttribute(
      "href",
      "/admin/entrenadores/1",
    );
  });

  it("writes one group in singular", () => {
    expect(coachMeta(coach({ groupCount: 1 }))).toBe("Gimnasia artística · 1 grupo · Activo");
  });

  it("shows the designed empty state", () => {
    render(<CoachList coaches={[]} />);
    expect(screen.getByRole("heading", { name: "Aún no hay entrenadores" })).toBeInTheDocument();
    expect(screen.getByText("Agrega la primera entrenadora para asignarle grupos.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Nuevo entrenador" })).toBeInTheDocument();
  });
});
