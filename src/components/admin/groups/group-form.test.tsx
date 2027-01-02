import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const router = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

import type { Group } from "@/lib/groups/groups";
import type { PersonalizedClass } from "@/lib/personalized/classes";
import { AFFECTED_TITLE } from "@/components/admin/hours/confirmed-change";
import type { SaveGroupAction, SaveGroupActionResult } from "@/lib/groups/schema";

import { GroupForm, SERVER_ERROR } from "./group-form";
import { ADD_FIRST_LEVEL, ADD_LEVEL, ALL_LEVELS_ADDED, LEVELS_HINT } from "./levels-field";

const GYM = { id: "8f1d3c2a-6b4e-4c1d-9a7b-2e5f6a7b8c9d", name: "Gimnasia artística", hasLevels: true };
const CHEER = { id: "4f1d3c2a-6b4e-4c1d-9a7b-2e5f6a7b8c9d", name: "Porras", hasLevels: false };
const LAURA = { id: "6f1d3c2a-6b4e-4c1d-9a7b-2e5f6a7b8c9d", name: "Laura Pérez" };

const GROUP: Group = {
  id: "5f1d3c2a-6b4e-4c1d-9a7b-2e5f6a7b8c9d",
  name: "Nivel 2 tarde",
  disciplineId: GYM.id,
  discipline: GYM.name,
  hasLevels: true,
  levels: [2, 3],
  recreational: false,
  coachId: LAURA.id,
  coachName: LAURA.name,
  slots: [{ weekday: 3, startsAt: "16:00", endsAt: "17:30" }],
};

const LEVEL_NAMES = ["Prenivel", "Nivel 1", "Nivel 2", "Nivel 3", "Nivel 4", "Nivel 5", "Recreativo"];

const field = (label: string) => screen.getByLabelText(label, { exact: true });
const fill = (label: string, value: string) => fireEvent.change(field(label), { target: { value } });
const toggle = (day: string) => fireEvent.click(screen.getByRole("button", { name: day }));
const levelMenu = () => screen.queryByRole("button", { name: /^Niveles / });
const openLevels = () => fireEvent.keyDown(levelMenu()!, { key: "Enter" });
const addLevel = (level: string) => {
  openLevels();
  fireEvent.click(screen.getByRole("menuitem", { name: level }));
};
const removeButton = (level: string) => screen.getByRole("button", { name: `Quitar ${level}` });
const chosenLevels = () => {
  const list = screen.queryByRole("list", { name: "Niveles agregados" });
  return list ? within(list).getAllByRole("listitem").map((level) => level.textContent) : [];
};
const times = (day: string) => {
  const slot = within(screen.getByRole("group", { name: day }));
  return { start: slot.getByLabelText("Hora de inicio"), end: slot.getByLabelText("Hora de fin") };
};

function setup({
  group = null,
  result = { status: "saved" },
  coaches = [LAURA],
}: {
  group?: Group | null;
  result?: SaveGroupActionResult;
  coaches?: (typeof LAURA)[];
} = {}) {
  const action = vi.fn<SaveGroupAction>(async () => result);
  render(<GroupForm group={group} disciplines={[GYM, CHEER]} coaches={coaches} action={action} />);
  return action;
}

async function submit() {
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Guardar grupo" }));
  });
}

beforeEach(() => router.push.mockReset());

describe("GroupForm ('Admin · … · grupo nuevo')", () => {
  it("asks for the ADR fields: the levels, as many as train then, and no room", () => {
    setup();
    for (const label of ["Nombre del grupo", "Disciplina", "Entrenador"]) expect(field(label)).toBeInTheDocument();
    expect(levelMenu()).toHaveAccessibleName(`Niveles ${ADD_FIRST_LEVEL}`);
    expect(levelMenu()).toHaveAccessibleDescription(LEVELS_HINT);
    expect(screen.queryByText(/sala/i)).toBeNull();
    openLevels();
    expect(screen.getAllByRole("menuitem").map((level) => level.textContent)).toEqual(LEVEL_NAMES);
  });

  it("adds levels as tags, in their order, and offers only the ones left", () => {
    setup();
    for (const level of ["Nivel 3", "Recreativo", "Nivel 2"]) addLevel(level);
    expect(chosenLevels()).toEqual(["Nivel 2", "Nivel 3", "Recreativo"]);
    expect(screen.getByRole("status")).toHaveTextContent("Nivel 2 agregado.");
    expect(levelMenu()).toHaveAccessibleName(`Niveles ${ADD_LEVEL}`);
    openLevels();
    expect(screen.getAllByRole("menuitem").map((level) => level.textContent)).toEqual([
      "Prenivel", "Nivel 1", "Nivel 4", "Nivel 5",
    ]);
  });

  it("takes a level away with its X, says it and keeps the focus in the field", () => {
    setup();
    for (const level of ["Nivel 2", "Nivel 3", "Recreativo"]) addLevel(level);
    fireEvent.click(removeButton("Nivel 3"));
    expect(chosenLevels()).toEqual(["Nivel 2", "Recreativo"]);
    expect(screen.getByRole("status")).toHaveTextContent("Nivel 3 quitado.");
    expect(removeButton("Recreativo")).toHaveFocus();
    fireEvent.click(removeButton("Recreativo"));
    expect(removeButton("Nivel 2")).toHaveFocus();
    fireEvent.click(removeButton("Nivel 2"));
    expect(chosenLevels()).toEqual([]);
    expect(levelMenu()).toHaveFocus();
  });

  it("has nothing left to add with every level in the group", () => {
    setup();
    for (const level of LEVEL_NAMES) addLevel(level);
    expect(chosenLevels()).toEqual(LEVEL_NAMES);
    expect(levelMenu()).toHaveAccessibleName(`Niveles ${ALL_LEVELS_ADDED}`);
    expect(levelMenu()).toHaveAttribute("aria-disabled", "true");
    openLevels();
    expect(screen.queryByRole("menu")).toBeNull();
    fireEvent.click(removeButton("Prenivel"));
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("opens the times of each chosen day, starting from the last one", () => {
    setup();
    expect(screen.queryByLabelText("Hora de inicio")).toBeNull();
    toggle("Lunes");
    expect(screen.getByRole("button", { name: "Lunes" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.change(times("Lunes").start, { target: { value: "16:00" } });
    fireEvent.change(times("Lunes").end, { target: { value: "17:30" } });
    toggle("Miércoles");
    expect(times("Miércoles").start).toHaveValue("16:00");
    expect(times("Miércoles").end).toHaveValue("17:30");
    toggle("Lunes");
    expect(screen.queryByRole("group", { name: "Lunes" })).toBeNull();
    expect(times("Miércoles").start).toHaveValue("16:00");
  });

  it("lists every mistake in the summary, naming the day of a time", async () => {
    const action = setup();
    toggle("Sábado");
    await submit();
    const summary = screen.getByRole("alert");
    expect(summary).toHaveFocus();
    expect(within(summary).getAllByRole("link").map((link) => link.textContent)).toEqual([
      "Nombre del grupo: Escribe el nombre del grupo.",
      "Disciplina: Elige la disciplina.",
      "Entrenador: Elige el entrenador.",
      "Niveles: Elige al menos un nivel.",
      "Hora de inicio del sábado: Escribe la hora de inicio.",
      "Hora de fin del sábado: Escribe la hora de fin.",
    ]);
    expect(within(summary).getByRole("link", { name: /^Niveles/ })).toHaveAttribute("href", `#${levelMenu()!.id}`);
    expect(levelMenu()).toHaveAccessibleDescription(`Elige al menos un nivel. ${LEVELS_HINT}`);
    expect(times("Sábado").start).toHaveAccessibleDescription("Escribe la hora de inicio.");
    expect(action).not.toHaveBeenCalled();
  });

  it("asks for at least one day and links the summary to the day control", async () => {
    setup();
    await submit();
    const link = screen.getByRole("link", { name: "Días: Elige al menos un día." });
    const days = screen.getByRole("group", { name: "Días" });
    expect(link).toHaveAttribute("href", `#${days.id}`);
    expect(days).toHaveAccessibleDescription("Elige al menos un día.");
    toggle("Lunes");
    expect(screen.queryByText("Elige al menos un día.")).toBeNull();
  });

  it("saves and goes to the first day of the group", async () => {
    const action = setup();
    fill("Nombre del grupo", "Nivel 2 tarde");
    fill("Disciplina", GYM.id);
    addLevel("Recreativo");
    addLevel("Nivel 2");
    fill("Entrenador", LAURA.id);
    toggle("Miércoles");
    fireEvent.change(times("Miércoles").start, { target: { value: "16:00" } });
    fireEvent.change(times("Miércoles").end, { target: { value: "17:30" } });
    toggle("Lunes");
    await submit();
    expect(action).toHaveBeenCalledExactlyOnceWith({
      name: "Nivel 2 tarde",
      disciplineId: GYM.id,
      levels: ["2", "recreational"],
      coachId: LAURA.id,
      slots: [
        { weekday: 1, startsAt: "16:00", endsAt: "17:30" },
        { weekday: 3, startsAt: "16:00", endsAt: "17:30" },
      ],
    }, null);
    expect(router.push).toHaveBeenCalledExactlyOnceWith("/admin/horarios?dia=1");
  });

  it("asks no level for Porras (L65)", async () => {
    const action = setup({ group: GROUP });
    fill("Disciplina", CHEER.id);
    expect(levelMenu()).toBeNull();
    await submit();
    expect(action).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ disciplineId: CHEER.id, levels: ["recreational"] }),
      null,
    );
  });

  it("asks before it takes the hour of a booked class, and saves with exactly what was shown", async () => {
    const booked = {
      id: "3f1d3c2a-6b4e-4c1d-9a7b-2e5f6a7b8c9d",
      athleteName: "Sofía Ramírez",
      coachName: LAURA.name,
      date: "2027-01-13",
      startsAt: "16:00",
      endsAt: "17:00",
      keepsClass: true,
    } as PersonalizedClass & { keepsClass: boolean };
    const action = setup({
      group: GROUP,
      result: { status: "confirm", affected: { classes: [booked], groupClasses: [], groups: [] } },
    });
    await submit();
    const dialog = screen.getByRole("alertdialog", { name: AFFECTED_TITLE });
    expect(within(dialog).getByText("Sofía Ramírez")).toBeInTheDocument();
    expect(router.push).not.toHaveBeenCalled();

    action.mockResolvedValueOnce({ status: "saved" });
    await act(async () => fireEvent.click(within(dialog).getByRole("button", { name: "Confirmar cambio" })));
    expect(action).toHaveBeenLastCalledWith(expect.objectContaining({ name: GROUP.name }), {
      classIds: [booked.id],
      makeup: null,
    });
    expect(router.push).toHaveBeenCalledExactlyOnceWith("/admin/horarios?dia=3");
  });

  it("starts again without levels when it leaves Porras", () => {
    setup({ group: { ...GROUP, disciplineId: CHEER.id, levels: [], recreational: true } });
    fill("Disciplina", GYM.id);
    expect(chosenLevels()).toEqual([]);
  });

  it("loads the group being edited", () => {
    setup({ group: GROUP });
    expect(screen.getByRole("heading", { name: "Editar grupo" })).toBeInTheDocument();
    expect(field("Nombre del grupo")).toHaveValue("Nivel 2 tarde");
    expect(chosenLevels()).toEqual(["Nivel 2", "Nivel 3"]);
    expect(field("Entrenador")).toHaveValue(LAURA.id);
    expect(times("Miércoles").end).toHaveValue("17:30");
  });

  it("asks for another coach when the current one is no longer active", async () => {
    const action = setup({ group: GROUP, coaches: [{ id: GYM.id, name: "Diego Castro" }] });
    expect(field("Entrenador")).toHaveValue("");
    await submit();
    expect(field("Entrenador")).toHaveAccessibleDescription("Elige el entrenador.");
    expect(action).not.toHaveBeenCalled();
  });

  it("shows the errors of the server without leaving the screen", async () => {
    setup({ group: GROUP, result: { status: "invalid", fieldErrors: { coachId: "Elige un entrenador activo." } } });
    await submit();
    expect(field("Entrenador")).toHaveAccessibleDescription("Elige un entrenador activo.");
    expect(router.push).not.toHaveBeenCalled();
  });

  it.each([
    [{ status: "error" } as const, SERVER_ERROR],
    [{ status: "error", message: "Este grupo ya no existe." } as const, "Este grupo ya no existe."],
  ])("shows the server alert for %j", async (result, message) => {
    setup({ group: GROUP, result });
    await submit();
    expect(screen.getByRole("alert")).toHaveTextContent(message);
  });
});
