import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import type { ScheduleGroup } from "@/lib/groups/groups";

import { GroupSchedule } from "./group-schedule";

const group = (override: Partial<ScheduleGroup> = {}): ScheduleGroup => ({
  id: "g1",
  name: "Nivel 2 tarde",
  disciplineId: "d",
  discipline: "Gimnasia artística",
  hasLevels: true,
  modality: "competitive",
  level: 2,
  coachId: "c1",
  coachName: "Laura Pérez",
  slots: [{ weekday: 3, startsAt: "15:30", endsAt: "17:30" }],
  athletes: 12,
  ...override,
});

const SAME_HOUR = [
  group({ id: "g3", name: "Nivel 3", level: 3, athletes: 1 }),
  group({ id: "g5", name: "Nivel 5", level: 5, coachId: "c2", coachName: "Ana Díaz", athletes: 4 }),
  group(),
];

describe("GroupSchedule ('Admin · … · horarios')", () => {
  it("offers the seven days and marks the current one", () => {
    render(<GroupSchedule groups={[group()]} day={3} />);
    const days = within(screen.getByRole("group", { name: "Día" })).getAllByRole("link");
    expect(days.map((day) => day.textContent)).toEqual(["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"]);
    expect(screen.getByRole("link", { name: "Miércoles" })).toHaveAttribute("aria-current", "true");
    expect(screen.getByRole("link", { name: "Sábado" })).toHaveAttribute("href", "/admin/horarios?dia=6");
  });

  it("shows the groups of the same hours in one card, by coach, with no clash warning (L65)", () => {
    render(<GroupSchedule groups={SAME_HOUR} day={3} />);
    const block = within(screen.getByRole("region", { name: "Clases de 15:30 a 17:30" }));
    expect(block.getByText("3 grupos · 17 deportistas")).toBeInTheDocument();
    expect(block.getAllByRole("heading", { level: 3 }).map((coach) => coach.textContent)).toEqual([
      "Ana Díaz",
      "Laura Pérez",
    ]);
    // The meta does not repeat a name that already is the level.
    expect(block.getAllByRole("listitem").map((row) => row.textContent)).toEqual([
      "Nivel 54 deportistasEditar",
      "Nivel 2 tardeNivel 2 · 12 deportistasEditar",
      "Nivel 31 deportistaEditar",
    ]);
    expect(block.getByRole("link", { name: "Editar Nivel 2 tarde" })).toHaveAttribute("href", "/admin/horarios/g1");
    expect(screen.queryByText(/Choque/)).toBeNull();
  });

  it("separates the hours of the day, in order", () => {
    render(
      <GroupSchedule
        day={3}
        groups={[
          group({ id: "late", name: "Nivel 1 avanzado", slots: [{ weekday: 3, startsAt: "17:30", endsAt: "19:30" }] }),
          group(),
          group({ id: "other", name: "Otro día", slots: [{ weekday: 4, startsAt: "08:00", endsAt: "09:00" }] }),
        ]}
      />,
    );
    const day = within(screen.getByRole("region", { name: "Clases del miércoles" }));
    expect(day.getAllByRole("heading", { level: 2 }).map((hours) => hours.textContent)).toEqual([
      "15:30 a 17:30",
      "17:30 a 19:30",
    ]);
    expect(day.queryByText("Otro día")).toBeNull();
  });

  it("shows the whole week by day, one card per time", () => {
    render(<GroupSchedule day={1} groups={SAME_HOUR} />);
    const week = within(screen.getByRole("region", { name: "Semana" }));
    expect(week.getAllByRole("heading", { level: 3 })).toHaveLength(7);
    expect(week.getAllByRole("listitem").map((item) => item.textContent)).toEqual([
      "15:30 a 17:30Ana DíazNivel 5Laura PérezNivel 2 tarde, Nivel 3",
    ]);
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
