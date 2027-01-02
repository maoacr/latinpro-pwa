import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const router = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

import type { Slot } from "@/lib/groups/week";
import type { Affected, ChangeResult, CoachWeek, ConfirmableAction, GroupClassChange, HourValues } from "@/lib/hours/hours";
import { HOURS_MESSAGES } from "@/lib/hours/hours";
import { CLASS_REASONS, OTHER_REASON } from "@/lib/hours/reasons";

import { CANCEL_CLASS, CLASS_REQUIRED, CancelGroupClass } from "./cancel-group-class";
import { AFFECTED_TITLE, AffectedDialog, CLASSES_TITLE, GROUPS_TITLE, MAKEUP_QUESTION, MAKEUP_REQUIRED, WITHOUT_COACH_TITLE } from "./confirmed-change";
import { CoachWeekForm, SOURCES } from "./coach-week-form";
import { ACADEMY_WORDS, COACH_WORDS, FOLLOWER_WORDS, Holidays, HoursExceptions } from "./hours-exceptions";
import { Makeups } from "./makeups";
import { DETAIL_HINT, DETAIL_LABEL, ReasonField } from "./reason-field";
import { WeeklyHoursForm, copyToWeek } from "./weekly-hours-form";

const TODAY = "2026-12-30";
const saved = async (): Promise<ChangeResult> => ({ status: "saved" });

const booked = {
  id: "p1",
  athleteName: "Sofía Ramírez",
  coachName: "Laura Pérez",
  date: "2027-01-02",
  startsAt: "09:00",
  endsAt: "10:00",
  keepsClass: false,
} as Affected["classes"][number];
const affected: Affected = {
  classes: [booked],
  groupClasses: [{ name: "Nivel 2 tarde", count: 1 }],
  groups: [{ name: "Porras", weekday: 6, startsAt: "16:00", endsAt: "18:00" }],
};

const click = (name: string | RegExp) => act(async () => void fireEvent.click(screen.getByRole("button", { name })));
const change = (label: string | RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

beforeEach(() => vi.clearAllMocks());

describe("WeeklyHoursForm", () => {
  const morning: Slot = { weekday: 1, startsAt: "08:00", endsAt: "12:00" };

  function setup({ action = vi.fn<ConfirmableAction<HourValues[]>>(saved), hours = [morning] } = {}) {
    render(
      <WeeklyHoursForm hours={hours} title="Horario general" intro="Las horas." closedLabel="Cerrado" action={action} />,
    );
    return action;
  }

  it("shows the days without hours as closed, and adds the afternoon after the morning", async () => {
    const action = setup();
    expect(screen.getAllByText("Cerrado")).toHaveLength(6);
    await click("Agregar horas al lunes");
    const times = within(screen.getByRole("group", { name: "Lunes" })).getAllByLabelText(/Lunes, (desde|hasta)/);
    expect(times.map((input) => (input as HTMLInputElement).value)).toEqual(["08:00", "12:00", "14:00", "20:00"]);
    await click("Guardar horario");
    expect(action).toHaveBeenCalledExactlyOnceWith([morning, { weekday: 1, startsAt: "14:00", endsAt: "20:00" }], null);
  });

  it("repeats a day in the whole week", async () => {
    expect(copyToWeek([morning, { weekday: 2, startsAt: "09:00", endsAt: "10:00" }], 1)).toHaveLength(7);
    setup();
    await click("Usar las horas del lunes toda la semana");
    expect(screen.queryByText("Cerrado")).toBeNull();
  });

  it("names the day of a wrong range in the summary", async () => {
    const action = setup();
    change("Lunes, hasta", "07:00");
    await click("Guardar horario");
    expect(screen.getByRole("link", { name: `Lunes, hasta: ${HOURS_MESSAGES.endAfterStart}` })).toBeInTheDocument();
    expect(screen.getByLabelText("Lunes, hasta")).toHaveAccessibleDescription(HOURS_MESSAGES.endAfterStart);
    expect(action).not.toHaveBeenCalled();
  });

  it("does not leave the academy without hours, but a coach can have none", async () => {
    const academy = setup();
    await click(/Quitar las horas/);
    await click("Guardar horario");
    expect(screen.getByRole("alert")).toHaveTextContent(HOURS_MESSAGES.empty);
    expect(academy).not.toHaveBeenCalled();
  });

  it("shows what the change affects, and sends it again with what was seen", async () => {
    const action = vi.fn<ConfirmableAction<HourValues[]>>(saved);
    action.mockResolvedValueOnce({ status: "confirm", affected: { ...affected, groupClasses: [] } });
    setup({ action });
    await click("Guardar horario");
    const dialog = within(screen.getByRole("alertdialog", { name: AFFECTED_TITLE }));
    expect(dialog.getByRole("region", { name: CLASSES_TITLE })).toHaveTextContent(
      "Sofía RamírezSábado 2 de enero · 09:00 a 10:00 · con Laura Pérez",
    );
    expect(dialog.queryByRole("region", { name: WITHOUT_COACH_TITLE })).toBeNull();
    expect(dialog.getByRole("region", { name: GROUPS_TITLE })).toHaveTextContent("PorrasSábado · 16:00 a 18:00");
    await click("Confirmar cambio");
    expect(action).toHaveBeenLastCalledWith([morning], { classIds: ["p1"], makeup: null });
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });
});

describe("AffectedDialog", () => {
  it("tells the classes that are cancelled from the ones that only lose their coach (L109)", () => {
    const keeps = { ...booked, id: "p2", athleteName: "Mateo Gómez", keepsClass: true };
    const waiting = { ...keeps, id: "p3", athleteName: "Ana Ruiz", coachId: null, coachName: null, keepsClass: false };
    render(<AffectedDialog affected={{ ...affected, classes: [booked, keeps, waiting] }} pending={false} onConfirm={vi.fn()} onClose={vi.fn()} />);
    expect(screen.getByRole("region", { name: CLASSES_TITLE })).toHaveTextContent(/Sofía Ramírez.*Ana RuizSábado 2 de enero · 09:00 a 10:00/);
    expect(screen.getByRole("region", { name: CLASSES_TITLE })).not.toHaveTextContent("Mateo");
    expect(screen.getByRole("region", { name: WITHOUT_COACH_TITLE })).toHaveTextContent("Mateo GómezSábado 2 de enero · 09:00 a 10:00 · con Laura Pérez");
  });
});

describe("CoachWeekForm (L81)", () => {
  const monday: Slot = { weekday: 1, startsAt: "08:00", endsAt: "12:00" };
  const LABEL = "Cuándo da personalizadas";

  function setup(week: CoachWeek) {
    const saveSource = vi.fn<ConfirmableAction<"academy" | "none">>(saved);
    const saveHours = vi.fn<ConfirmableAction<HourValues[]>>(saved);
    render(<CoachWeekForm week={week} academy={[monday]} saveSource={saveSource} saveHours={saveHours} />);
    return { saveSource, saveHours };
  }

  it("shows the hours of the academy with nothing to load or to save", () => {
    setup({ source: "academy", hours: [monday] });
    expect(screen.getByLabelText(LABEL)).toHaveValue("academy");
    expect(screen.getByLabelText(LABEL)).toHaveAccessibleDescription(SOURCES.academy.hint);
    expect(screen.getAllByRole("listitem")[0]).toHaveTextContent("Lunes08:00 a 12:00");
    expect(screen.queryByRole("button")).toBeNull();
    expect(document.querySelector("input")).toBeNull();
  });

  it("starts her own hours from the ones of the academy", async () => {
    const { saveSource, saveHours } = setup({ source: "academy", hours: [monday] });
    change(LABEL, "own");
    expect(screen.getByLabelText("Lunes, desde")).toHaveValue("08:00");
    change("Lunes, desde", "10:00");
    await click("Guardar horario");
    expect(saveHours).toHaveBeenCalledExactlyOnceWith([{ ...monday, startsAt: "10:00" }], null);
    expect(saveSource).not.toHaveBeenCalled();
  });

  it("goes back to the academy, or takes her out, after showing the classes that are lost", async () => {
    const { saveSource } = setup({ source: "own", hours: [{ ...monday, startsAt: "09:00" }] });
    expect(screen.getByLabelText("Lunes, desde")).toHaveValue("09:00");
    change(LABEL, "academy");
    expect(screen.queryByLabelText("Lunes, desde")).toBeNull();
    await click("Guardar horario");
    expect(saveSource).toHaveBeenLastCalledWith("academy", null);

    saveSource.mockResolvedValueOnce({ status: "confirm", affected: { ...affected, groupClasses: [], groups: [] } });
    change(LABEL, "none");
    await click("Guardar horario");
    expect(screen.getByRole("alertdialog", { name: AFFECTED_TITLE })).toHaveTextContent("Sofía Ramírez");
    await click("Confirmar cambio");
    expect(saveSource).toHaveBeenLastCalledWith("none", { classIds: ["p1"], makeup: null });
  });

  it("asks for at least one day before saving her own hours", async () => {
    const { saveHours } = setup({ source: "own", hours: [monday] });
    await click(/^Quitar las horas/);
    await click("Guardar horario");
    expect(screen.getByRole("alert")).toHaveTextContent("Deja al menos un día con horas.");
    expect(saveHours).not.toHaveBeenCalled();
  });
});

describe("HoursExceptions", () => {
  const setup = (save = vi.fn(saved), owner: string | null = null, words = ACADEMY_WORDS) => {
    render(
      <HoursExceptions
        owner={owner}
        words={words}
        exceptions={[
          { id: "e1", kind: "closed", fromDate: "2027-01-01", toDate: "2027-01-01", startsAt: null, endsAt: null, reason: "Año Nuevo" },
        ]}
        today={TODAY}
        save={save}
        remove={remove}
      />,
    );
    return save;
  };
  const remove = vi.fn(saved);

  it("closes a day only after deciding whether its group classes are made up", async () => {
    const save = vi.fn(saved);
    save.mockResolvedValueOnce({ status: "confirm", affected } as never);
    setup(save);
    await click("Agregar cierre o fecha");
    change("Primer día", "2027-01-11");
    change("Motivo", "Festivo");
    await click("Guardar fecha");
    const dialog = within(screen.getByRole("alertdialog"));
    expect(dialog.getByRole("group", { name: MAKEUP_QUESTION })).toBeInTheDocument();
    await click("Confirmar cambio");
    expect(dialog.getByRole("alert")).toHaveTextContent(MAKEUP_REQUIRED);
    expect(save).toHaveBeenCalledOnce();
    await click("No se reponen");
    expect(dialog.getByText("No se les descuentan a las deportistas de su paquete.")).toBeInTheDocument();
    await click("Confirmar cambio");
    expect(save).toHaveBeenLastCalledWith(expect.objectContaining({ fromDate: "2027-01-11", allDay: true, reason: "Festivo" }), {
      classIds: ["p1"],
      makeup: false,
    });
    expect(screen.getByRole("button", { name: "Agregar cierre o fecha" })).toBeInTheDocument();
  });

  it("asks for the reason of a closure and the hours of part of a day", async () => {
    const save = setup();
    await click("Agregar cierre o fecha");
    change("Primer día", "2027-01-11");
    fireEvent.click(screen.getByLabelText("Todo el día"));
    await click("Guardar fecha");
    expect(screen.getByLabelText("Desde")).toHaveAccessibleDescription(HOURS_MESSAGES.startRequired);
    expect(screen.getByLabelText("Motivo")).toHaveAccessibleDescription(
      `${HOURS_MESSAGES.reasonRequired} ${ACADEMY_WORDS.reasonHint}`,
    );
    expect(save).not.toHaveBeenCalled();
  });

  it("does not ask why a coach does not come", async () => {
    const save = setup(undefined, "c1", COACH_WORDS);
    await click("Agregar fecha");
    change("Primer día", "2027-01-11");
    await click("Guardar fecha");
    expect(save).toHaveBeenCalledOnce();
  });

  it("offers a coach who follows the academy only the dates she does not come", async () => {
    render(<HoursExceptions owner="c1" words={FOLLOWER_WORDS} onlyClosures exceptions={[]} today={TODAY} save={vi.fn(saved)} remove={remove} />);
    await click("Agregar fecha");
    expect(screen.getByLabelText("Primer día")).toBeInTheDocument();
    expect(screen.queryByLabelText("Qué pasa")).toBeNull();
  });

  it("removes a date", async () => {
    setup();
    await click("Quitar: Viernes 1 de enero");
    expect(remove).toHaveBeenCalledExactlyOnceWith("e1", null);
    expect(router.refresh).toHaveBeenCalled();
  });
});

describe("ReasonField", () => {
  it("offers the list, and saves the detail of another reason in its place", () => {
    const onChange = vi.fn();
    render(<ReasonField id="reason" required maxLength={100} onChange={onChange} />);
    expect(screen.getAllByRole("option").map(({ textContent }) => textContent)).toEqual([
      "Selecciona un motivo",
      ...CLASS_REASONS,
      OTHER_REASON,
    ]);
    change("Motivo", "Clima");
    expect(onChange).toHaveBeenLastCalledWith("Clima");
    expect(screen.queryByLabelText(DETAIL_LABEL)).toBeNull();
    change("Motivo", OTHER_REASON);
    expect(onChange).toHaveBeenLastCalledWith(OTHER_REASON);
    expect(screen.getByLabelText(DETAIL_LABEL)).toHaveAccessibleDescription(DETAIL_HINT);
    change(DETAIL_LABEL, " Grabación de un video ");
    expect(onChange).toHaveBeenLastCalledWith("Grabación de un video");
    change(DETAIL_LABEL, " ");
    expect(onChange).toHaveBeenLastCalledWith(OTHER_REASON);
  });
});

describe("Holidays", () => {
  it("offers to close each one, and never closes by itself", async () => {
    const save = vi.fn(saved);
    render(
      <Holidays
        holidays={[
          { date: "2027-01-01", name: "Año Nuevo", closed: true },
          { date: "2027-01-11", name: "Reyes Magos", closed: false },
        ]}
        save={save}
      />,
    );
    expect(screen.getAllByRole("button")).toHaveLength(1);
    await click("Cerrar el lunes 11 de enero");
    expect(save).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ kind: "closed", allDay: true, fromDate: "2027-01-11", reason: "Festivo: Reyes Magos" }),
      null,
    );
  });
});

describe("classes of a group that do not happen (L75)", () => {
  const pending: GroupClassChange = {
    id: "x1",
    groupId: "g1",
    groupName: "Nivel 2 tarde",
    date: "2027-01-01",
    startsAt: "16:00",
    endsAt: "18:00",
    reason: "Año Nuevo",
    makeup: true,
    makeupDate: null,
    makeupStartsAt: null,
    makeupEndsAt: null,
  };

  it("sets the date of a make-up, or gives it up", async () => {
    const action = vi.fn(saved);
    render(<Makeups changes={[pending]} today={TODAY} action={action} />);
    expect(screen.getByText("Por reponer")).toBeInTheDocument();
    await click(/Poner fecha a la reposición de Nivel 2 tarde/);
    await click("Guardar reposición");
    expect(screen.getByRole("alert")).toHaveTextContent("Elige la fecha y la hora.");
    change("Fecha", "2027-01-09");
    await click("Guardar reposición");
    expect(action).toHaveBeenCalledExactlyOnceWith("x1", { makeup: true, date: "2027-01-09", startsAt: "16:00" }, null);
    await click(/Poner fecha/);
    await click("No se va a reponer");
    expect(action).toHaveBeenLastCalledWith("x1", { makeup: false, date: null, startsAt: null }, null);
  });

  it("cancels one class with its reason and the decision for the whole group", async () => {
    const action = vi.fn(saved);
    render(<CancelGroupClass classes={[{ date: "2027-01-08", startsAt: "16:00", endsAt: "18:00" }]} action={action} />);
    await click(CANCEL_CLASS);
    await click("Cancelar clase");
    expect(screen.getByLabelText("Clase")).toHaveAccessibleDescription(CLASS_REQUIRED);
    expect(screen.getByText(MAKEUP_REQUIRED)).toBeInTheDocument();
    expect(action).not.toHaveBeenCalled();
    change("Clase", "2027-01-08 16:00");
    change("Motivo", "Clima");
    await click("Se repone");
    await click("Cancelar clase");
    expect(action).toHaveBeenCalledExactlyOnceWith({ date: "2027-01-08", startsAt: "16:00", reason: "Clima", makeup: true });
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });
});
