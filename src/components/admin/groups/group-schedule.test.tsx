import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import type { Group } from "@/lib/groups/groups";

import { GroupSchedule } from "./group-schedule";

const group = (override: Partial<Group> = {}): Group => ({
  id: "g1",
  name: "Nivel 2 tarde",
  disciplineId: "d",
  discipline: "Gimnasia artística",
  modality: "competitive",
  level: 2,
  coachId: "c1",
  coachName: "Laura Pérez",
  slots: [{ weekday: 3, startsAt: "16:00", endsAt: "17:30" }],
  ...override,
});

describe("GroupSchedule ('Admin · … · horarios')", () => {
  it("offers the seven days and marks the current one", () => {
    render(<GroupSchedule groups={[group()]} day={3} />);
    const days = within(screen.getByRole("group", { name: "Día" })).getAllByRole("link");
    expect(days.map((day) => day.textContent)).toEqual(["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"]);
    expect(screen.getByRole("link", { name: "Miércoles" })).toHaveAttribute("aria-current", "true");
    expect(screen.getByRole("link", { name: "Sábado" })).toHaveAttribute("href", "/admin/horarios?dia=6");
  });

  it("lists the classes of the day by time, with level, coach and end time and no room", () => {
    render(
      <GroupSchedule
        day={3}
        groups={[
          group({ id: "g2", name: "Recreativo", modality: "recreational", level: null, slots: [{ weekday: 3, startsAt: "08:00", endsAt: "09:00" }] }),
          group(),
          group({ id: "g3", name: "Otro día", slots: [{ weekday: 4, startsAt: "08:00", endsAt: "09:00" }] }),
        ]}
      />,
    );
    const rows = within(screen.getByRole("region", { name: "Clases del miércoles" })).getAllByRole("listitem");
    expect(rows.map((row) => row.textContent)).toEqual([
      "08:00 · RecreativoRecreativo · Laura Pérez · Hasta las 09:00Editar",
      "16:00 · Nivel 2 tardeNivel 2 · Laura Pérez · Hasta las 17:30Editar",
    ]);
    expect(within(rows[1]).getByRole("link", { name: "Editar Nivel 2 tarde" })).toHaveAttribute(
      "href",
      "/admin/horarios/g1",
    );
  });

  it("says when the day has no classes, keeping the filter", () => {
    render(<GroupSchedule groups={[group()]} day={7} />);
    expect(screen.getByText("No hay clases este día.")).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Día" })).toBeInTheDocument();
  });

  it("shows the designed empty state without groups", () => {
    render(<GroupSchedule groups={[]} day={1} />);
    expect(screen.getByRole("heading", { name: "Aún no hay grupos" })).toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Día" })).toBeNull();
    expect(screen.getByRole("link", { name: "Nuevo grupo" })).toHaveAttribute("href", "/admin/horarios/nuevo");
  });
});
