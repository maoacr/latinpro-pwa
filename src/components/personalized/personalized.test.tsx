import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const router = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

import type { BookingCalendar, CalendarHour, ClassCoach } from "@/lib/personalized/calendar";
import type { AssignCoachAction, BookAction, PersonalizedClass, PersonalizedSummary } from "@/lib/personalized/classes";

import { AdminClasses } from "./admin-classes";
import { COACH_REQUIRED, FREE_COACH } from "./assign-coach";
import { AthletePersonalized, NOTHING_TO_BOOK } from "./athlete-personalized";
import { AthletePicker } from "./athlete-picker";
import { CANCEL_TITLE } from "./cancel-class";
import { COACH_COMING, ClassDetail, type ClassDetailProps } from "./class-detail";
import { HOUR_REQUIRED, HourPicker, NO_HOURS, type PickerReader } from "./hour-picker";
import { MoveClass } from "./move-class";
import { ProfileClasses } from "./profile-classes";

// Wednesday, December 30, 2026.
const TODAY = "2026-12-30";
const LAURA = "c1";
const DIEGO = "c2";

const free = (...hours: string[]): CalendarHour[] => hours.map((startsAt) => ({ startsAt, state: "free" }));
const calendar: BookingCalendar = {
  classMinutes: 60,
  noticeHours: 24,
  maxPerHour: 3,
  months: [
    { month: "2026-12-01", available: 1 },
    { month: "2027-01-01", available: 1 },
  ],
  bookable: 2,
  days: [
    { date: "2026-12-30", hours: [{ startsAt: "19:00", state: "full", booked: 3 }] },
    { date: "2026-12-31", hours: [...free("09:00"), { startsAt: "10:00", state: "full", booked: 3 }, { startsAt: "11:00", state: "hers" }, ...free("15:00")] },
    { date: "2027-01-02", hours: free("09:00", "10:00") },
  ],
  groups: [
    { id: "g1", name: "Nivel 2 tarde", discipline: "Gimnasia artística", hasLevels: true, levels: [2], recreational: false },
    { id: "g2", name: "Porras", discipline: "Porras", hasLevels: false, levels: [], recreational: true },
  ],
  groupClasses: [
    { groupId: "g1", date: "2026-12-31", startsAt: "15:30", endsAt: "17:30" },
    { groupId: "g2", date: "2026-12-31", startsAt: "15:00", endsAt: "17:00" },
  ],
};

const item = (over: Partial<PersonalizedClass> = {}): PersonalizedClass => ({
  id: "p1",
  athleteId: "a1",
  athleteName: "Sofía Ramírez",
  coachId: LAURA,
  coachName: "Laura Pérez",
  date: "2027-01-02",
  startsAt: "09:00",
  endsAt: "10:00",
  status: "scheduled",
  attendance: null,
  movedFrom: null,
  cancelReason: null,
  cancelledByAthlete: false,
  canChange: true,
  noticeHours: 24,
  ...over,
});

const summary = (over: Partial<PersonalizedSummary> = {}): PersonalizedSummary => ({
  month: "2026-12-01",
  purchased: 8,
  carriedIn: 0,
  scheduled: 5,
  taken: 3,
  missed: 0,
  available: 3,
  bookable: 3,
  ...over,
});

const click = (name: string | RegExp) => act(async () => void fireEvent.click(screen.getByRole("button", { name })));
const choose = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const day = (name: string | RegExp) => screen.getByRole("button", { name });
const hour = (name: string) => screen.getByRole("radio", { name });

beforeEach(() => vi.clearAllMocks());

describe("HourPicker ('Admin · … · agendar | calendario', L109)", () => {
  function setup({
    action = vi.fn<BookAction>(async () => ({ status: "saved" })),
    data = calendar,
    reader = "athlete",
  }: { action?: BookAction; data?: BookingCalendar; reader?: PickerReader } = {}) {
    const props = { reader, today: TODAY, submitLabel: "Agendar clase", success: "Clase agendada", action, cancelHref: "/volver", doneHref: "/lista" };
    const view = render(<HourPicker calendar={data} {...props} />);
    return { action, read: (next: BookingCalendar) => view.rerender(<HourPicker calendar={next} {...props} />) };
  }

  it("opens on the first day with free hours, and says what happens in each one", () => {
    setup();
    expect(screen.getByRole("grid", { name: "Diciembre de 2026" })).toBeInTheDocument();
    expect(day("Jueves 31 de diciembre, 2 horas libres")).toHaveAttribute("aria-pressed", "true");
    expect(screen.getAllByRole("radio").map((radio) => [radio.getAttribute("value"), (radio as HTMLInputElement).disabled])).toEqual([
      ["09:00", false],
      ["10:00", true],
      ["11:00", true],
      ["15:00", false],
    ]);
    expect(hour("09:00 a 10:00")).not.toHaveAccessibleDescription();
    expect(hour("10:00 a 11:00")).toHaveAccessibleDescription("Lleno");
    expect(hour("11:00 a 12:00")).toHaveAccessibleDescription("Ya tienes clase a esa hora");
    // Only so she knows: it can be booked.
    expect(hour("15:00 a 16:00")).toHaveAccessibleDescription("Clase de grupo: Nivel 2 tarde (Nivel 2), Porras");
  });

  it("books the day and the hour, without a coach", async () => {
    const { action } = setup();
    fireEvent.click(hour("15:00 a 16:00"));
    expect(screen.getByText("Mañana · 15:00 a 16:00")).toHaveAttribute("aria-live", "polite");
    await click("Agendar clase");
    expect(action).toHaveBeenCalledExactlyOnceWith({ date: "2026-12-31", startsAt: "15:00" });
    expect(router.push).toHaveBeenCalledExactlyOnceWith("/lista");
  });

  it("asks for the hour", async () => {
    const { action } = setup();
    await click("Agendar clase");
    expect(screen.getByRole("alert")).toHaveTextContent(HOUR_REQUIRED);
    expect(hour("09:00 a 10:00")).toHaveFocus();
    expect(action).not.toHaveBeenCalled();
  });

  it("does not choose a day without hours, and keeps the hour in another day that has it", () => {
    setup();
    fireEvent.click(hour("09:00 a 10:00"));
    const closed = day("Martes 29 de diciembre, sin horas libres");
    expect(closed).toHaveAttribute("aria-disabled", "true");
    fireEvent.click(closed);
    expect(hour("09:00 a 10:00")).toBeChecked();
    expect(day(/^Jueves 31/)).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(day("Mes siguiente"));
    expect(screen.getByRole("grid", { name: "Enero de 2027" })).toBeInTheDocument();
    fireEvent.click(day("Sábado 2 de enero, 2 horas libres"));
    expect(screen.getByText("Sábado 2 de enero · 09:00 a 10:00")).toBeInTheDocument();
  });

  it("goes around the days with the keyboard, one stop in the tab order", () => {
    setup();
    const stops = () => within(screen.getByRole("grid")).getAllByRole("button").filter(({ tabIndex }) => tabIndex === 0);
    expect(stops()).toEqual([day(/^Jueves 31/)]);
    day(/^Jueves 31/).focus();
    const press = (key: string) => fireEvent.keyDown(document.activeElement!, { key });
    press("ArrowLeft");
    expect(day("Miércoles 30 de diciembre, hoy, sin horas libres")).toHaveFocus();
    press("PageDown");
    expect(screen.getByRole("grid", { name: "Enero de 2027" })).toBeInTheDocument();
    expect(day(/^Sábado 30 de enero/)).toHaveFocus();
    expect(stops()).toEqual([document.activeElement]);
    press("Home");
    expect(day(/^Lunes 25 de enero/)).toHaveFocus();
  });

  it("has nowhere else to go in the last month, and says so without losing the focus", () => {
    setup();
    fireEvent.click(day("Mes siguiente"));
    expect(day("Mes siguiente")).toHaveAttribute("aria-disabled", "true");
    fireEvent.click(day("Mes siguiente"));
    expect(screen.getByRole("grid", { name: "Enero de 2027" })).toBeInTheDocument();
  });

  it("says when somebody else took the last place, and does not keep it chosen", async () => {
    const { read } = setup({ action: async () => ({ status: "full" }) });
    fireEvent.click(hour("09:00 a 10:00"));
    await click("Agendar clase");
    expect(screen.getByRole("alert")).toHaveTextContent("Esa hora ya se llenó. Elige otra.");
    expect(router.refresh).toHaveBeenCalledOnce();
    expect(router.push).not.toHaveBeenCalled();
    const [first, , ...rest] = calendar.days;
    read({ ...calendar, days: [first, { date: "2026-12-31", hours: [{ startsAt: "09:00", state: "full" }, ...free("15:00")] }, ...rest] });
    expect(hour("09:00 a 10:00")).not.toBeChecked();
    expect(hour("09:00 a 10:00")).toBeDisabled();
  });

  it("does not lose the choice when the signal fails", async () => {
    setup({ action: async () => Promise.reject(new Error("network")) });
    fireEvent.click(hour("09:00 a 10:00"));
    await click("Agendar clase");
    expect(screen.getByRole("alert")).toHaveTextContent("No pudimos guardar el cambio.");
    expect(hour("09:00 a 10:00")).toBeChecked();
  });

  it("lets an admin go over the limit after a warning, and opens the class to assign its coach", async () => {
    const action = vi.fn<BookAction>(async () => ({ status: "saved", classId: "p9" }));
    setup({ action, reader: "admin" });
    fireEvent.click(day("Jueves 31 de diciembre, 2 horas libres"));
    expect(hour("10:00 a 11:00")).toHaveAccessibleDescription("Lleno: 3 personalizadas");
    fireEvent.click(hour("10:00 a 11:00"));
    expect(screen.getByRole("status")).toHaveTextContent("A esa hora ya hay 3 personalizadas y el máximo es 3.");
    await click("Agendar clase");
    expect(action).toHaveBeenCalledExactlyOnceWith({ date: "2026-12-31", startsAt: "10:00", overLimit: true });
    expect(router.push).toHaveBeenCalledExactlyOnceWith("/admin/personalizados/p9");
  });

  it("says when there are no free hours", () => {
    setup({ data: { ...calendar, days: [calendar.days[0]] } });
    expect(screen.getByRole("note")).toHaveTextContent(NO_HOURS);
    expect(screen.getByRole("link", { name: "Volver" })).toHaveAttribute("href", "/volver");
  });

  it("moves a class from its day, and says what happens to its coach", () => {
    const days = [...calendar.days, { date: "2027-01-08", hours: [{ startsAt: "09:00", state: "current" as const }, ...free("10:00")] }];
    const move = (of: PersonalizedClass) => (
      <MoveClass item={of} calendar={{ ...calendar, days }} reader="athlete" today={TODAY} action={vi.fn()} detailHref="/detalle" />
    );
    const { rerender } = render(move(item({ date: "2027-01-08" })));
    expect(screen.getByRole("note")).toHaveTextContent(
      "Ahora está para: Viernes 8 de enero · 09:00 a 10:00 · con Laura Pérez. Si a la nueva hora no está libre, la academia asigna otro entrenador.",
    );
    expect(day("Viernes 8 de enero, 1 hora libre")).toHaveAttribute("aria-pressed", "true");
    expect(hour("09:00 a 10:00")).toBeDisabled();
    expect(hour("09:00 a 10:00")).toHaveAccessibleDescription("Es la hora de ahora");
    rerender(move(item({ date: "2027-01-08", coachId: null, coachName: null })));
    expect(screen.getByRole("note")).toHaveTextContent(/09:00 a 10:00\.$/);
  });
});

describe("AssignCoach (L109)", () => {
  const coach = (over: Partial<ClassCoach>): ClassCoach => ({ id: LAURA, name: "Laura Pérez", works: true, busy: false, groupClasses: [], ...over });
  const coaches = [
    coach({}),
    coach({ id: DIEGO, name: "Diego Castro", groupClasses: [{ name: "Porras", startsAt: "09:00", endsAt: "11:00" }] }),
    coach({ id: "c3", name: "Ana Moreno", busy: true }),
  ];
  const waiting = item({ coachId: null, coachName: null });
  function show(of = waiting, action = vi.fn<AssignCoachAction>(async () => ({ status: "saved" }))) {
    const detail = (next: PersonalizedClass) => (
      <ClassDetail item={next} reader="admin" today={TODAY} backHref="/lista" coaches={coaches} assignAction={action} />
    );
    const view = render(detail(of));
    return { action, read: (next: PersonalizedClass) => view.rerender(detail(next)) };
  }

  it("says what each coach has at that hour, and only another personalized class is in the way", async () => {
    const { action } = show();
    expect(screen.getByText("Sin entrenador")).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Laura Pérez" })).toHaveAccessibleDescription(FREE_COACH);
    expect(screen.getByRole("radio", { name: "Ana Moreno" })).toBeDisabled();
    await click("Asignar entrenador");
    expect(screen.getByRole("alert")).toHaveTextContent(COACH_REQUIRED);
    expect(action).not.toHaveBeenCalled();
    const diego = screen.getByRole("radio", { name: "Diego Castro" });
    expect(diego).toHaveAccessibleDescription("Tiene clase de grupo: Porras, 09:00 a 11:00");
    fireEvent.click(diego);
    await click("Asignar entrenador");
    expect(action).toHaveBeenCalledExactlyOnceWith(DIEGO, null);
    expect(router.refresh).toHaveBeenCalledOnce();
    expect(screen.queryByRole("button", { name: "Dejar sin entrenador" })).toBeNull();
  });

  it("changes her or takes her out, saying who had the class", async () => {
    const { action } = show(item());
    expect(screen.getByRole("radio", { name: "Laura Pérez" })).toBeChecked();
    await click("Guardar cambio");
    expect(action).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("radio", { name: "Diego Castro" }));
    await click("Guardar cambio");
    expect(action).toHaveBeenLastCalledWith(DIEGO, LAURA);
    await click("Dejar sin entrenador");
    expect(action).toHaveBeenLastCalledWith(null, LAURA);
  });

  it("starts again from who has it when another admin was first, and keeps the reason", async () => {
    const { read } = show(waiting, vi.fn<AssignCoachAction>(async () => ({ status: "changed" })));
    fireEvent.click(screen.getByRole("radio", { name: "Laura Pérez" }));
    await click("Asignar entrenador");
    expect(router.refresh).toHaveBeenCalledOnce();
    read(item({ coachId: DIEGO, coachName: "Diego Castro" }));
    expect(screen.getByRole("radio", { name: "Diego Castro" })).toBeChecked();
    expect(screen.getByRole("alert")).toHaveTextContent(/^Alguien más cambió el entrenador/);
  });

  it("is only for the admin: the athlete reads that it is coming", () => {
    render(<ClassDetail item={waiting} reader="athlete" today={TODAY} backHref="/lista" />);
    expect(screen.getByText("Entrenador por asignar")).toBeInTheDocument();
    expect(screen.getByText(COACH_COMING)).toBeInTheDocument();
    expect(screen.getByText("Agendada")).toBeInTheDocument();
    expect(screen.queryByRole("radio")).toBeNull();
  });
});

describe("ClassDetail ('Deportista · … · detalle')", () => {
  const show = (props: Partial<ClassDetailProps>) =>
    render(<ClassDetail item={item()} reader="athlete" today={TODAY} backHref="/lista" {...props} />);

  it("lets the athlete move it, or cancel it knowing she gets it back", async () => {
    const cancelAction = vi.fn(async () => ({ status: "saved" as const }));
    show({ moveHref: "/mover", cancelAction });
    expect(screen.getByText("Sábado 2 de enero · 09:00 a 10:00")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Mover clase" })).toHaveAttribute("href", "/mover");
    await click("Cancelar clase");
    const dialog = within(screen.getByRole("alertdialog", { name: CANCEL_TITLE }));
    expect(dialog.getByText("Recuperas tu clase para agendarla en otra fecha de enero.")).toBeInTheDocument();
    expect(dialog.queryByLabelText("Motivo")).toBeNull();
    await act(async () => void fireEvent.click(dialog.getByRole("button", { name: "Cancelar clase" })));
    expect(cancelAction).toHaveBeenCalledOnce();
    expect(router.refresh).toHaveBeenCalledOnce();
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it("asks an admin for the reason, which the athlete reads", async () => {
    const cancelAction = vi.fn(async () => ({ status: "saved" as const }));
    show({ reader: "admin", cancelAction });
    await click("Cancelar clase");
    const dialog = within(screen.getByRole("alertdialog"));
    const send = () => act(async () => void fireEvent.click(dialog.getByRole("button", { name: "Cancelar clase" })));
    await send();
    expect(dialog.getByLabelText("Motivo")).toHaveAccessibleDescription("Selecciona un motivo. La deportista lo lee.");
    expect(cancelAction).not.toHaveBeenCalled();
    fireEvent.change(dialog.getByLabelText("Motivo"), { target: { value: "Clima" } });
    await send();
    expect(cancelAction).toHaveBeenCalledExactlyOnceWith("Clima");
  });

  it("forgets the reason of an admin who went back", async () => {
    const cancelAction = vi.fn(async () => ({ status: "saved" as const }));
    show({ reader: "admin", cancelAction });
    await click("Cancelar clase");
    fireEvent.change(screen.getByLabelText("Motivo"), { target: { value: "Clima" } });
    await click("Volver");
    await click("Cancelar clase");
    await click("Cancelar clase");
    expect(screen.getByLabelText("Motivo")).toHaveAccessibleDescription(/^Selecciona un motivo/);
    expect(cancelAction).not.toHaveBeenCalled();
  });

  it("explains to her why she can no longer change it", () => {
    show({ item: item({ date: TODAY, canChange: false }), moveHref: "/mover", cancelAction: vi.fn() });
    expect(screen.getByRole("note")).toHaveTextContent("Los cambios se hacen mínimo 24 horas antes.");
    expect(screen.queryByRole("link", { name: "Mover clase" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Cancelar clase" })).toBeNull();
  });

  it("uses the notice of that class, not the one of today", () => {
    show({ item: item({ date: TODAY, canChange: false, noticeHours: 48 }) });
    expect(screen.getByRole("note")).toHaveTextContent("Los cambios se hacen mínimo 48 horas antes.");
  });

  it("says why it was cancelled and where it was before", () => {
    show({ item: item({ status: "cancelled", cancelReason: "Festivo", canChange: false, movedFrom: "2027-01-01 15:00" }) });
    expect(screen.getByText("Motivo: Festivo")).toBeInTheDocument();
    expect(screen.getByText("Antes: viernes 1 de enero · 15:00")).toBeInTheDocument();
  });

  it("lets the coach mark it with one tap, and says why not", async () => {
    const markAction = vi.fn(async () => ({ status: "out_of_window" as const }));
    show({ item: item({ date: TODAY }), reader: "coach", markAction });
    expect(screen.queryByText("Laura Pérez")).toBeNull();
    await click("Asistió");
    expect(markAction).toHaveBeenCalledExactlyOnceWith("present");
    expect(screen.getByRole("alert")).toHaveTextContent("Esta clase no se puede marcar hoy.");
  });
});

describe("the lists", () => {
  it("athlete: her month, the button to book and her classes", () => {
    render(
      <AthletePersonalized
        summary={summary({ missed: 1, carriedIn: 1 })}
        classes={[item(), item({ id: "p0", date: "2026-12-20", attendance: "present" })]}
        noticeHours={24}
        today={TODAY}
      />,
    );
    const value = (label: string) => screen.getByText(label, { selector: "dt" }).nextElementSibling;
    expect(value("Pagadas")).toHaveTextContent("8");
    expect(value("Por agendar")).toHaveTextContent("3");
    const lead = within(screen.getByRole("region", { name: "Te faltan 3 clases por agendar" }));
    expect(lead.getByText(/^Pagaste 8 clases este mes\. Escoge el día y la hora/)).toBeInTheDocument();
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "33");
    expect(screen.getByText("1 clase viene del mes pasado. Faltaste a 1 clase, que se descuenta.")).toBeInTheDocument();
    expect(lead.getByRole("link", { name: "Agendar clase" })).toHaveAttribute("href", "/deportista/clases/personalizadas/agendar");
    expect(within(screen.getByRole("region", { name: "Próximas" })).getByRole("link")).toHaveAttribute(
      "href",
      "/deportista/clases/personalizadas/p1",
    );
    expect(screen.getByRole("region", { name: "Anteriores y canceladas" })).toHaveTextContent("Tomada");
  });

  it("athlete without any: how she gets them", () => {
    const none = summary({ purchased: 0, scheduled: 0, taken: 0, available: 0, bookable: 0 });
    render(<AthletePersonalized summary={none} classes={[]} noticeHours={24} today={TODAY} />);
    expect(screen.getByRole("note")).toHaveTextContent(NOTHING_TO_BOOK);
    expect(screen.queryByRole("link", { name: "Agendar clase" })).toBeNull();
    expect(screen.queryByRole("progressbar")).toBeNull();
  });

  it("admin: who still has to book, and the coming classes", () => {
    render(<AdminClasses classes={[item()]} athletes={[{ id: "a2", name: "Mateo Gómez", available: 1 }]} isPast={false} today={TODAY} />);
    expect(screen.getByRole("link", { name: "Agendar clase a Mateo Gómez" })).toHaveAttribute(
      "href",
      "/admin/personalizados/agendar?deportista=a2",
    );
    const row = within(screen.getByRole("region", { name: "Próximas clases" })).getByRole("link");
    expect(row).toHaveTextContent("Sofía RamírezSábado 2 de enero · 09:00 a 10:00 · con Laura PérezAgendada");
    expect(row).toHaveAttribute("href", "/admin/personalizados/p1");
  });

  it("admin: first the ones that wait for a coach, apart from the others (L109)", () => {
    const waiting = item({ id: "p2", coachId: null, coachName: null });
    const { rerender } = render(<AdminClasses classes={[waiting, item()]} athletes={[]} isPast={false} today={TODAY} />);
    const row = within(screen.getByRole("region", { name: "Sin entrenador" })).getByRole("link");
    expect(row).toHaveTextContent("Sofía RamírezSábado 2 de enero · 09:00 a 10:00Sin entrenador");
    expect(row).toHaveAttribute("href", "/admin/personalizados/p2");
    expect(within(screen.getByRole("region", { name: "Próximas clases" })).getAllByRole("link")).toHaveLength(1);
    rerender(<AdminClasses classes={[waiting]} athletes={[]} isPast={false} today={TODAY} />);
    expect(screen.queryByRole("region", { name: "Próximas clases" })).toBeNull();
  });

  it("admin: an empty view says so", () => {
    render(<AdminClasses classes={[]} athletes={[]} isPast today={TODAY} />);
    expect(screen.getByText("No hay clases en los últimos 3 meses.")).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Con clases por agendar" })).toBeNull();
  });

  it("admin: choosing the athlete opens her free hours", async () => {
    render(<AthletePicker athletes={[{ id: "a2", name: "Mateo Gómez", available: 2 }]} value="" />);
    expect(screen.getByRole("option", { name: "Mateo Gómez · 2 clases por agendar" })).toBeInTheDocument();
    await act(async () => choose("Deportista", "a2"));
    expect(router.replace).toHaveBeenCalledExactlyOnceWith("/admin/personalizados/agendar?deportista=a2");
  });

  it("profile: what she has left, and booking only while she is active", () => {
    const { rerender } = render(<ProfileClasses athleteId="a1" summary={summary()} classes={[]} today={TODAY} isActive />);
    expect(screen.getByRole("link", { name: "Agendar clase" })).toHaveAttribute(
      "href",
      "/admin/personalizados/agendar?deportista=a1",
    );
    rerender(<ProfileClasses athleteId="a1" summary={summary()} classes={[]} today={TODAY} isActive={false} />);
    expect(screen.queryByRole("link", { name: "Agendar clase" })).toBeNull();
    expect(screen.getByRole("note")).toHaveTextContent("primero reactívala");
  });
});
