import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const router = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

import type { Group } from "@/lib/groups/groups";
import type { PersonalizedClass } from "@/lib/personalized/classes";
import { AFFECTED_TITLE } from "@/components/admin/hours/confirmed-change";
import type { SaveGroupAction, SaveGroupActionResult } from "@/lib/groups/schema";

import { GroupForm, SERVER_ERROR } from "./group-form";

const GYM = { id: "8f1d3c2a-6b4e-4c1d-9a7b-2e5f6a7b8c9d", name: "Gimnasia artística", hasLevels: true };
const CHEER = { id: "4f1d3c2a-6b4e-4c1d-9a7b-2e5f6a7b8c9d", name: "Porras", hasLevels: false };
const LAURA = { id: "6f1d3c2a-6b4e-4c1d-9a7b-2e5f6a7b8c9d", name: "Laura Pérez" };

const GROUP: Group = {
  id: "5f1d3c2a-6b4e-4c1d-9a7b-2e5f6a7b8c9d",
  name: "Nivel 2 tarde",
  disciplineId: GYM.id,
  discipline: GYM.name,
  hasLevels: true,
  modality: "competitive",
  level: 2,
  coachId: LAURA.id,
  coachName: LAURA.name,
  slots: [{ weekday: 3, startsAt: "16:00", endsAt: "17:30" }],
};

const field = (label: string) => screen.getByLabelText(label, { exact: true });
const fill = (label: string, value: string) => fireEvent.change(field(label), { target: { value } });
const toggle = (day: string) => fireEvent.click(screen.getByRole("button", { name: day }));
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
  it("asks for the ADR fields: modality and level, no room", () => {
    setup();
    for (const label of ["Nombre del grupo", "Disciplina", "Modalidad", "Entrenador"]) {
      expect(field(label)).toBeInTheDocument();
    }
    expect(screen.queryByLabelText("Nivel")).toBeNull();
    expect(screen.queryByText(/sala/i)).toBeNull();
    fill("Modalidad", "competitive");
    expect(within(field("Nivel")).getAllByRole("option")).toHaveLength(7);
    fill("Modalidad", "recreational");
    expect(screen.queryByLabelText("Nivel")).toBeNull();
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
      "Modalidad: Elige la modalidad.",
      "Entrenador: Elige el entrenador.",
      "Hora de inicio del sábado: Escribe la hora de inicio.",
      "Hora de fin del sábado: Escribe la hora de fin.",
    ]);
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
    fill("Modalidad", "competitive");
    fill("Nivel", "2");
    fill("Entrenador", LAURA.id);
    toggle("Miércoles");
    fireEvent.change(times("Miércoles").start, { target: { value: "16:00" } });
    fireEvent.change(times("Miércoles").end, { target: { value: "17:30" } });
    toggle("Lunes");
    await submit();
    expect(action).toHaveBeenCalledExactlyOnceWith({
      name: "Nivel 2 tarde",
      disciplineId: GYM.id,
      modality: "competitive",
      level: "2",
      coachId: LAURA.id,
      slots: [
        { weekday: 1, startsAt: "16:00", endsAt: "17:30" },
        { weekday: 3, startsAt: "16:00", endsAt: "17:30" },
      ],
    }, null);
    expect(router.push).toHaveBeenCalledExactlyOnceWith("/admin/horarios?dia=1");
  });

  it("asks neither modality nor level for Porras (L65)", async () => {
    const action = setup({ group: GROUP });
    fill("Disciplina", CHEER.id);
    expect(screen.queryByLabelText("Modalidad", { exact: true })).toBeNull();
    expect(screen.queryByLabelText("Nivel", { exact: true })).toBeNull();
    await submit();
    expect(action).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ disciplineId: CHEER.id, modality: "recreational", level: "" }),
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
    } as PersonalizedClass;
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

  it("offers Prenivel before level 1 and keeps it when editing", () => {
    setup({ group: { ...GROUP, level: 0 } });
    expect(field("Nivel")).toHaveDisplayValue("Prenivel");
    expect(within(field("Nivel")).getAllByRole("option").map((option) => option.textContent)).toEqual([
      "Elige el nivel", "Prenivel", "Nivel 1", "Nivel 2", "Nivel 3", "Nivel 4", "Nivel 5",
    ]);
  });

  it("loads the group being edited", () => {
    setup({ group: GROUP });
    expect(screen.getByRole("heading", { name: "Editar grupo" })).toBeInTheDocument();
    expect(field("Nombre del grupo")).toHaveValue("Nivel 2 tarde");
    expect(field("Nivel")).toHaveValue("2");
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
