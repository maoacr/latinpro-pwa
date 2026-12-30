import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import type { ScheduleGroup } from "@/lib/groups/groups";

import { AthleteClasses } from "./athlete-classes";
import { CoachAgenda } from "./coach-agenda";
import { EMPTY_TITLE } from "./empty-classes";

const novice: ScheduleGroup = {
  id: "g1",
  name: "Nivel 1 novato",
  disciplineId: "d",
  discipline: "Gimnasia artística",
  hasLevels: true,
  modality: "competitive",
  level: 1,
  coachId: "c1",
  coachName: "Laura Pérez",
  slots: [
    { weekday: 1, startsAt: "15:30", endsAt: "17:30" },
    { weekday: 3, startsAt: "15:30", endsAt: "17:30" },
  ],
  athletes: 8,
};
const cheer: ScheduleGroup = {
  ...novice,
  id: "g2",
  name: "Porras",
  discipline: "Porras",
  hasLevels: false,
  modality: "recreational",
  level: null,
  slots: [{ weekday: 1, startsAt: "15:30", endsAt: "17:30" }],
  athletes: 14,
};

describe("CoachAgenda ('Entrenador · … · agenda')", () => {
  // Wednesday, December 30, 2026.
  const today = "2026-12-30";

  it("shows the levels she leads at once in one card, without her name", () => {
    render(<CoachAgenda groups={[cheer, novice]} day={1} today={today} />);
    const block = within(screen.getByRole("region", { name: "Clases de 15:30 a 17:30" }));
    expect(block.getByText("2 grupos · 22 deportistas")).toBeInTheDocument();
    expect(block.getAllByRole("listitem").map((row) => row.textContent)).toEqual([
      "Nivel 1 novatoNivel 1 · 8 deportistasPasar asistencia",
      "Porras14 deportistasPasar asistencia",
    ]);
    expect(screen.queryByText("Laura Pérez")).toBeNull();
    expect(screen.queryByRole("link", { name: /Editar/ })).toBeNull();
    expect(screen.getByRole("link", { name: "Martes" })).toHaveAttribute("href", "/entrenador/agenda?dia=2");
  });

  it("leads each class of this week up to today to its attendance, and not the coming ones", () => {
    const { rerender } = render(<CoachAgenda groups={[novice]} day={1} today={today} />);
    const link = () => screen.queryByRole("link", { name: "Pasar asistencia de Nivel 1 novato" });
    expect(link()).toHaveAttribute("href", "/entrenador/asistencia?clase=g1_2026-12-28_1530");
    rerender(<CoachAgenda groups={[novice]} day={3} today={today} />);
    expect(link()).toHaveAttribute("href", "/entrenador/asistencia?clase=g1_2026-12-30_1530");
    rerender(<CoachAgenda groups={[novice]} day={3} today="2026-12-29" />);
    expect(link()).toBeNull();
  });

  it("shows the empty state without groups", () => {
    render(<CoachAgenda groups={[]} day={1} today={today} />);
    expect(screen.getByRole("heading", { name: EMPTY_TITLE })).toBeInTheDocument();
  });
});

describe("AthleteClasses ('Deportista · … · mis clases')", () => {
  it("lists her classes in week order with the day, the hours and the group", () => {
    render(<AthleteClasses groups={[novice]} />);
    expect(screen.getAllByRole("listitem").map((row) => row.textContent)).toEqual([
      "Lunes · 15:30 a 17:30Nivel 1 novato · Gimnasia artística",
      "Miércoles · 15:30 a 17:30Nivel 1 novato · Gimnasia artística",
    ]);
  });

  it("names Porras once", () => {
    render(<AthleteClasses groups={[cheer]} />);
    expect(screen.getByRole("listitem")).toHaveTextContent("Lunes · 15:30 a 17:30Porras");
  });

  it("shows the designed empty state while she has no group", () => {
    render(<AthleteClasses groups={[]} />);
    expect(screen.getByRole("heading", { name: EMPTY_TITLE })).toBeInTheDocument();
  });
});
