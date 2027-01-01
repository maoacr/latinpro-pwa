import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const router = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

import type { BookAction, BookableHours, PersonalizedClass, PersonalizedSummary } from "@/lib/personalized/classes";

import { AdminClasses } from "./admin-classes";
import { AthletePersonalized, NOTHING_TO_BOOK } from "./athlete-personalized";
import { AthletePicker } from "./athlete-picker";
import { CANCEL_TITLE } from "./cancel-class";
import { ClassDetail, type ClassDetailProps } from "./class-detail";
import { COACH_REQUIRED, DATE_REQUIRED, HOUR_REQUIRED, HourPicker, NO_HOURS } from "./hour-picker";
import { MoveClass } from "./move-class";
import { ProfileClasses } from "./profile-classes";

// Wednesday, December 30, 2026.
const TODAY = "2026-12-30";
const LAURA = "c1";
const DIEGO = "c2";

const hours: BookableHours = {
  classMinutes: 60,
  noticeHours: 24,
  months: [
    { month: "2026-12-01", available: 1 },
    { month: "2027-01-01", available: 0 },
  ],
  bookable: 1,
  coaches: [
    { id: DIEGO, name: "Diego Castro", days: [{ date: "2027-01-02", hours: ["09:00"] }] },
    {
      id: LAURA,
      name: "Laura Pérez",
      days: [
        { date: "2027-01-02", hours: ["09:00", "10:00", "15:00"] },
        { date: "2027-01-03", hours: ["10:00"] },
      ],
    },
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
const hourNames = () => screen.getAllByRole("radio").map((radio) => radio.getAttribute("aria-label"));

beforeEach(() => vi.clearAllMocks());

describe("HourPicker ('Admin · … · agendar')", () => {
  function setup(action = vi.fn<BookAction>(async () => ({ status: "saved" })), data = hours) {
    render(
      <HourPicker
        hours={data}
        today={TODAY}
        submitLabel="Agendar clase"
        success="Clase agendada"
        action={action}
        cancelHref="/volver"
        doneHref="/lista"
      />,
    );
    return action;
  }

  it("offers only the free days and hours of the chosen coach, and books the choice", async () => {
    const action = setup();
    expect(screen.getByLabelText("Fecha")).toBeDisabled();
    choose("Entrenador", LAURA);
    expect(within(screen.getByLabelText("Fecha")).getAllByRole("option").map((option) => option.textContent)).toEqual([
      "Elige la fecha",
      "Sábado 2 de enero · 3 horas libres",
      "Domingo 3 de enero · 1 hora libre",
    ]);
    choose("Fecha", "2027-01-02");
    expect(hourNames()).toEqual(["09:00 a 10:00", "10:00 a 11:00", "15:00 a 16:00"]);
    fireEvent.click(screen.getByRole("radio", { name: "15:00 a 16:00" }));
    expect(screen.getByText("Sábado 2 de enero · 15:00 a 16:00 · con Laura Pérez")).toBeInTheDocument();
    await click("Agendar clase");
    expect(action).toHaveBeenCalledExactlyOnceWith({ coachId: LAURA, date: "2027-01-02", startsAt: "15:00" });
    expect(router.push).toHaveBeenCalledExactlyOnceWith("/lista");
  });

  it("asks for what is missing, one step at a time", async () => {
    const action = setup();
    await click("Agendar clase");
    expect(screen.getByLabelText("Entrenador")).toHaveAccessibleDescription(COACH_REQUIRED);
    expect(screen.getByLabelText("Entrenador")).toHaveFocus();
    choose("Entrenador", LAURA);
    await click("Agendar clase");
    expect(screen.getByLabelText("Fecha")).toHaveAccessibleDescription(DATE_REQUIRED);
    choose("Fecha", "2027-01-02");
    await click("Agendar clase");
    expect(screen.getByRole("alert")).toHaveTextContent(HOUR_REQUIRED);
    expect(screen.getAllByRole("radio")[0]).toHaveFocus();
    expect(action).not.toHaveBeenCalled();
  });

  it("keeps the day and the hour when the other coach has them, and drops them when not", () => {
    setup();
    choose("Entrenador", LAURA);
    choose("Fecha", "2027-01-02");
    fireEvent.click(screen.getByRole("radio", { name: "09:00 a 10:00" }));
    choose("Entrenador", DIEGO);
    expect(screen.getByRole("radio", { name: "09:00 a 10:00" })).toBeChecked();
    choose("Entrenador", LAURA);
    fireEvent.click(screen.getByRole("radio", { name: "15:00 a 16:00" }));
    choose("Entrenador", DIEGO);
    expect(screen.getByLabelText("Fecha")).toHaveValue("2027-01-02");
    expect(screen.getByRole("radio", { name: "09:00 a 10:00" })).not.toBeChecked();
  });

  it("says when somebody else took the hour, and reads the free ones again", async () => {
    setup(vi.fn<BookAction>(async () => ({ status: "unavailable" })));
    choose("Entrenador", DIEGO);
    choose("Fecha", "2027-01-02");
    fireEvent.click(screen.getByRole("radio"));
    await click("Agendar clase");
    expect(screen.getByRole("alert")).toHaveTextContent("Esa hora ya no está libre. Elige otra.");
    expect(router.refresh).toHaveBeenCalledOnce();
    expect(router.push).not.toHaveBeenCalled();
  });

  it("does not lose the choice when the signal fails", async () => {
    setup(vi.fn<BookAction>(async () => Promise.reject(new Error("network"))));
    choose("Entrenador", DIEGO);
    choose("Fecha", "2027-01-02");
    fireEvent.click(screen.getByRole("radio"));
    await click("Agendar clase");
    expect(screen.getByRole("alert")).toHaveTextContent("No pudimos guardar el cambio.");
    expect(screen.getByRole("radio")).toBeChecked();
  });

  it("says when nobody has free hours", () => {
    setup(undefined, { ...hours, coaches: [] });
    expect(screen.getByRole("note")).toHaveTextContent(NO_HOURS);
    expect(screen.getByRole("link", { name: "Volver" })).toHaveAttribute("href", "/volver");
  });

  it("moves a class starting from its coach, and says where it is now", () => {
    render(<MoveClass item={item()} hours={hours} today={TODAY} action={vi.fn()} detailHref="/detalle" />);
    expect(screen.getByRole("note")).toHaveTextContent("Ahora está para: Sábado 2 de enero · 09:00 a 10:00 · con Laura Pérez.");
    expect(screen.getByLabelText("Entrenador")).toHaveValue(LAURA);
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
    expect(value("Compradas")).toHaveTextContent("8");
    expect(value("Restantes")).toHaveTextContent("3");
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "33");
    expect(screen.getByText("1 clase viene del mes pasado. Faltaste a 1 clase, que se descuenta.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Agendar clase" })).toHaveAttribute("href", "/deportista/clases/personalizadas/agendar");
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
