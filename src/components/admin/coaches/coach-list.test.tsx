import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import type { CoachListItem } from "@/lib/coaches/list";

import { CoachList, NO_ACTIVE, NO_PERSONALIZED, coachMeta } from "./coach-list";

const coach = (override: Partial<CoachListItem> = {}): CoachListItem => ({
  id: "1",
  name: "Laura Pérez",
  status: "active",
  reason: null,
  disciplines: ["Gimnasia artística"],
  groupCount: 3,
  takesPersonalized: true,
  initials: "LP",
  photoUrl: null,
  ...override,
});

describe("CoachList ('Admin · … · entrenadores')", () => {
  const left = coach({ id: "2", name: "Ana Moreno", status: "retired", reason: "Cambio de ciudad", groupCount: 0, initials: "AM" });
  const rowsOf = (name: string) =>
    within(screen.getByRole("region", { name })).getAllByRole("listitem").map((row) => row.textContent);

  it("shows each coach with discipline, groups and status, and apart the ones who left, with the reason", () => {
    render(<CoachList coaches={[coach(), left]} />);
    expect(rowsOf("Lista de entrenadores")).toEqual(["LPLaura PérezGimnasia artística · 3 grupos · ActivoHorarioEditar"]);
    expect(rowsOf("Dados de baja")).toEqual(["AMAna MorenoMotivo: Cambio de ciudadEditar"]);
    expect(screen.getByRole("link", { name: "Nuevo entrenador" })).toHaveAttribute(
      "href",
      "/admin/entrenadores/nuevo",
    );
  });

  it("has no list of the ones who left when nobody did, and says when nobody is active", () => {
    const { rerender } = render(<CoachList coaches={[coach()]} />);
    expect(screen.queryByRole("region", { name: "Dados de baja" })).toBeNull();
    rerender(<CoachList coaches={[left]} />);
    expect(screen.getByRole("region", { name: "Lista de entrenadores" })).toHaveTextContent(NO_ACTIVE);
  });

  it("shows her photo in the circle, and a link to edit her", () => {
    const { container } = render(<CoachList coaches={[coach({ photoUrl: "https://storage.test/laura" })]} />);
    expect(container.querySelector("img")).toHaveAttribute("src", "https://storage.test/laura");
    expect(screen.getByRole("link", { name: "Editar a Laura Pérez" })).toHaveAttribute(
      "href",
      "/admin/entrenadores/1",
    );
  });

  it("links her hours, and says when she takes no personalized classes", () => {
    render(<CoachList coaches={[coach()]} />);
    expect(screen.getByRole("link", { name: "Horario de Laura Pérez" })).toHaveAttribute("href", "/admin/entrenadores/1/horario");
    expect(coachMeta(coach({ takesPersonalized: false }))).toContain(NO_PERSONALIZED);
    expect(coachMeta({ ...left, takesPersonalized: false })).not.toContain(NO_PERSONALIZED);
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
