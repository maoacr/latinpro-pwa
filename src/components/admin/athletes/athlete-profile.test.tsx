import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const push = vi.fn();
const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, refresh }) }));
const success = vi.fn();
vi.mock("sonner", () => ({ toast: { success: (message: string) => success(message) } }));

import type { AccountLock } from "@/lib/auth/account-lock";
import type { AthleteProfile } from "@/lib/athletes/profile";
import { PROFILE_MESSAGES, type ProfileActionResult } from "@/lib/athletes/profile-schema";

import type { GroupOption } from "@/lib/groups/options";
import type { PlanSummary } from "@/lib/plans/plan-summary";

import { AthleteProfileView, PHOTOS_OFF, PHOTOS_ON } from "./athlete-profile";
import { AthleteGroupForm, GROUP_SAVED } from "./group-form";
import { ChangeEnrollmentForm } from "./profile-forms";
import { InactivateForm, ReactivateForm, RetireForm } from "./status-forms";
import { PROFILE_CONFLICT } from "./use-profile-form";

// The Radix checkbox measures itself; jsdom has no ResizeObserver.
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

const ID = "00000000-0000-4000-8000-0000000000bb";

const profile: AthleteProfile = {
  id: ID,
  username: "sofiaramirezg",
  firstName: "Sofía",
  secondName: null,
  firstSurname: "Ramírez",
  secondSurname: "Gómez",
  docType: "TI",
  docNumber: "1072345678",
  isMinor: true,
  status: "active",
  statusReason: null,
  statusReasonKind: null,
  registeredOn: "2019-06-01",
  photoPath: null,
  enrollments: [
    {
      id: "e1",
      disciplineId: "d1",
      discipline: "Gimnasia artística",
      hasLevels: true,
      modality: "competitive",
      level: 2,
    },
  ],
  levelHistory: [
    {
      id: "h3",
      enrollmentId: "e1",
      discipline: "Gimnasia artística",
      hasLevels: true,
      modality: "competitive",
      level: 5,
      effectiveFrom: "2999-03-01",
      author: "Ada Admin",
      scheduled: true,
    },
    {
      id: "h2",
      enrollmentId: "e1",
      discipline: "Gimnasia artística",
      hasLevels: true,
      modality: "competitive",
      level: 2,
      effectiveFrom: "2020-01-15",
      author: "Ada Admin",
      scheduled: false,
    },
    {
      id: "h1",
      enrollmentId: "e1",
      discipline: "Gimnasia artística",
      hasLevels: true,
      modality: "recreational",
      level: null,
      effectiveFrom: "2019-06-01",
      author: null,
      scheduled: false,
    },
  ],
};

const NO_PLAN: PlanSummary = {
  month: "2026-12-01",
  current: null,
  monthTotalCop: null,
  nextTotalCop: null,
  charged: false,
  monthClasses: null,
  scheduled: null,
};

const noop = vi.fn(async () => ({ status: "saved" as const }));
const cancelChange = vi.fn<(entryId: string) => Promise<ProfileActionResult>>(async () => ({ status: "saved" }));

beforeEach(() => {
  push.mockReset();
  refresh.mockReset();
  success.mockReset();
  cancelChange.mockReset();
  cancelChange.mockImplementation(async () => ({ status: "saved" }));
});

const group: GroupOption = {
  id: "g1",
  name: "Nivel 2 tarde",
  disciplineId: "d1",
  levels: [2],
  recreational: false,
  slots: [
    { weekday: 2, startsAt: "16:00", endsAt: "17:30" },
    { weekday: 4, startsAt: "16:00", endsAt: "17:30" },
  ],
};

function renderProfile(
  overrides: Partial<AthleteProfile> = {},
  tab: "datos" | "plan" = "datos",
  groups: GroupOption[] = [],
  photoUrl: string | null = null,
  canPublish = false,
  lock: AccountLock | null = { account: null, network: null },
) {
  return render(
    <AthleteProfileView
      profile={{ ...profile, ...overrides }}
      name="Sofía Ramírez"
      photoUrl={photoUrl}
      canPublish={canPublish}
      lock={lock}
      unlockAction={async () => ({ status: "saved" })}
      tab={tab}
      groups={groups}
      plan={tab === "plan" ? NO_PLAN : null}
      disciplines={[{ id: "d1", name: "Gimnasia artística", hasLevels: true }]}
      updateDetails={noop}
      addEnrollment={noop}
      cancelScheduledChange={cancelChange}
    />,
  );
}

describe("AthleteProfileView (S8, 'deportista perfil')", () => {
  it("says in every tab that failed attempts keep her out, and in Datos that nothing does (L97)", () => {
    const { unmount } = renderProfile();
    expect(screen.getByText("Sin bloqueos")).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Bloqueo de ingreso" })).toBeNull();
    unmount();
    renderProfile({}, "plan", [], null, false, { account: { failures: 5, until: "2027-01-10T21:32:00Z" }, network: null });
    expect(screen.getByRole("region", { name: "Bloqueo de ingreso" })).toHaveTextContent("Cuenta bloqueada hasta las 16:32");
  });

  it("shows her photo, or her initials; the admin sees it and does not change it (ADR-0035)", () => {
    const { container, unmount } = renderProfile({}, "datos", [], "https://storage.test/sofia");
    expect(container.querySelector("img")).toHaveAttribute("src", "https://storage.test/sofia");
    expect(screen.queryByRole("button", { name: /foto/i })).toBeNull();
    unmount();
    renderProfile();
    expect(screen.getByText("SR")).toBeInTheDocument();
  });

  it("says in every tab when her photos can be published (ADR-0040)", () => {
    renderProfile({}, "plan", [], null, true);
    expect(screen.getByText(PHOTOS_ON)).toBeInTheDocument();
    expect(screen.queryByText(PHOTOS_OFF)).toBeNull();
  });

  it("shows the header chips and only the tabs that have a screen", () => {
    renderProfile();
    const chips = screen.getByRole("list", { name: "Estado y plan" });
    expect(within(chips).getAllByRole("listitem").map((item) => item.textContent)).toEqual([
      "Activa",
      "Nivel 2",
      "Gimnasia artística",
      PHOTOS_OFF,
    ]);
    const tabs = screen.getByRole("navigation", { name: "Secciones del perfil" });
    expect(within(tabs).getAllByRole("link").map((link) => link.textContent)).toEqual([
      "Datos",
      "Salud",
      "Plan y nivel",
      "Pagos",
      "Asistencia",
      "Personalizados",
      "Documentos",
      "Términos",
    ]);
    expect(within(tabs).getByRole("link", { name: "Pagos" })).toHaveAttribute("href", expect.stringMatching(/\?tab=pagos$/));
    expect(within(tabs).getByRole("link", { name: "Datos" })).toHaveAttribute("aria-current", "page");
  });

  it("shows username and document read-only and the editable names", () => {
    renderProfile();
    const datos = screen.getByRole("region", { name: "Datos" });
    expect(datos).toHaveTextContent("Tarjeta de identidad · 1072345678");
    expect(datos).toHaveTextContent("sofiaramirezg");
    expect(screen.getByLabelText("Primer nombre")).toHaveValue("Sofía");
    expect(screen.getByLabelText("Segundo apellido")).toHaveValue("Gómez");
    expect(screen.queryByLabelText("Número de documento")).toBeNull();
    expect(screen.queryByLabelText("Usuario")).toBeNull();
    expect(screen.getByRole("link", { name: "Corregir documento" })).toHaveAttribute(
      "href",
      `/admin/deportistas/${ID}/documento`,
    );
  });

  it("offers Inactivar and Retirar for an active athlete", () => {
    renderProfile();
    expect(screen.getByRole("link", { name: "Inactivar a la deportista" })).toHaveAttribute(
      "href",
      `/admin/deportistas/${ID}/inactivar`,
    );
    expect(screen.getByRole("link", { name: "Retirar a la deportista" })).toHaveAttribute(
      "href",
      `/admin/deportistas/${ID}/retirar`,
    );
    expect(screen.queryByRole("link", { name: /Reactivar/ })).toBeNull();
  });

  it("shows the readable reason and Reactivar for a retired athlete", () => {
    renderProfile({ status: "retired", statusReasonKind: "city_change", statusReason: null });
    const datos = screen.getByRole("region", { name: "Datos" });
    expect(datos).toHaveTextContent("Motivo del retiro");
    expect(datos).toHaveTextContent("Cambio de ciudad");
    expect(screen.getByRole("link", { name: "Reactivar a la deportista" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Retirar/ })).toBeNull();
    expect(screen.queryByRole("link", { name: /Inactivar/ })).toBeNull();
  });

  it("lists the enrollments with Cambiar and the add form on Plan y nivel", () => {
    renderProfile({}, "plan");
    expect(screen.getByRole("link", { name: "Cambiar Nivel 2 · Gimnasia artística" })).toHaveAttribute(
      "href",
      `/admin/deportistas/${ID}/nivel?inscripcion=e1`,
    );
    expect(screen.getByRole("form", { name: "Agregar modalidad" })).toBeInTheDocument();
  });

  it("shows her package on Plan y nivel only (ADR-0013)", () => {
    const { unmount } = renderProfile({}, "plan");
    expect(screen.getByRole("region", { name: "Paquete" })).toHaveTextContent("Todavía no ha elegido paquete");
    unmount();
    renderProfile({}, "datos");
    expect(screen.queryByRole("region", { name: "Paquete" })).toBeNull();
  });

  it("shows Porras by its name, without a level to change (L65)", () => {
    const cheer = { id: "e9", disciplineId: "d2", discipline: "Porras", hasLevels: false, modality: "recreational", level: null } as const;
    renderProfile({ enrollments: [cheer], levelHistory: [] }, "plan");
    const chips = screen.getByRole("list", { name: "Estado y plan" });
    expect(within(chips).getAllByRole("listitem").map((item) => item.textContent)).toEqual(["Activa", "Porras", PHOTOS_OFF]);
    expect(screen.queryByRole("link", { name: /^Cambiar Porras/ })).toBeNull();
    expect(screen.queryByText("Recreativo", { selector: "p" })).toBeNull();
  });

  it("shows the level history newest first with date, modality, level, who and Programado (S10)", () => {
    renderProfile({}, "plan");
    const history = screen.getByRole("region", { name: "Historial de nivel" });
    const items = within(history).getAllByRole("listitem");
    expect(items.map((item) => item.textContent)).toEqual([
      "Nivel 5 · Gimnasia artísticaCompetitivo · Desde 1 de marzo de 2999 · Ada AdminProgramadoCancelar cambio",
      "Nivel 2 · Gimnasia artísticaCompetitivo · Desde 15 de enero de 2020 · Ada Admin",
      "Recreativo · Gimnasia artísticaRecreativo · Desde 1 de junio de 2019 · Registro inicial",
    ]);
  });

  it("offers 'Cancelar cambio' only on Programado entries and confirms before cancelling (S11)", async () => {
    renderProfile({}, "plan");
    const history = screen.getByRole("region", { name: "Historial de nivel" });
    const buttons = within(history).getAllByRole("button", { name: /^Cancelar cambio/ });
    expect(buttons).toHaveLength(1);
    expect(buttons[0]).toHaveAccessibleName("Cancelar cambio Nivel 5 · Gimnasia artística desde 1 de marzo de 2999");

    fireEvent.click(buttons[0]);
    const dialog = await screen.findByRole("alertdialog", { name: "¿Cancelar el cambio programado?" });
    expect(dialog).toHaveAccessibleDescription(
      "El cambio a Nivel 5 · Gimnasia artística desde el 1 de marzo de 2999 se elimina del historial. El nivel actual no cambia.",
    );
    expect(cancelChange).not.toHaveBeenCalled();

    fireEvent.click(within(dialog).getByRole("button", { name: "Cancelar cambio" }));
    await waitFor(() => expect(success).toHaveBeenCalledWith("Cambio programado cancelado"));
    expect(cancelChange).toHaveBeenCalledWith("h3");
    expect(refresh).toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
  });

  it("'Volver' closes the confirmation without cancelling", async () => {
    renderProfile({}, "plan");
    fireEvent.click(screen.getByRole("button", { name: /^Cancelar cambio Nivel 5/ }));
    const dialog = await screen.findByRole("alertdialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Volver" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(cancelChange).not.toHaveBeenCalled();
  });

  it("keeps the confirmation open with the error when cancelling fails", async () => {
    cancelChange.mockImplementation(async () => ({ status: "conflict" }));
    renderProfile({}, "plan");
    fireEvent.click(screen.getByRole("button", { name: /^Cancelar cambio Nivel 5/ }));
    const dialog = await screen.findByRole("alertdialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancelar cambio" }));
    await waitFor(() => expect(within(dialog).getByRole("alert")).toHaveTextContent(PROFILE_CONFLICT));
    expect(success).not.toHaveBeenCalled();
    expect(refresh).not.toHaveBeenCalled();
  });

  it("saves the names and refreshes with a toast", async () => {
    renderProfile();
    fireEvent.change(screen.getByLabelText("Primer nombre"), { target: { value: "Sofi" } });
    fireEvent.click(screen.getByRole("button", { name: "Guardar cambios" }));
    await waitFor(() => expect(success).toHaveBeenCalledWith("Datos guardados"));
    expect(noop).toHaveBeenCalledWith(expect.objectContaining({ firstName: "Sofi", isAdult: false }));
    expect(refresh).toHaveBeenCalled();
  });

  it("validates before calling the server", () => {
    noop.mockClear();
    renderProfile();
    fireEvent.change(screen.getByLabelText("Primer nombre"), { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: "Guardar cambios" }));
    expect(screen.getByLabelText("Primer nombre")).toHaveAccessibleDescription("Escribe el primer nombre.");
    expect(screen.getByRole("alert")).toHaveTextContent("Primer nombre: Escribe el primer nombre.");
    expect(noop).not.toHaveBeenCalled();
  });
});

describe("RetireForm ('deportista retiro', S10 reason list)", () => {
  it("warns about documents and requires the reason and RETIRAR", async () => {
    const action = vi.fn(async () => ({ status: "saved" as const }));
    render(<RetireForm athleteId={ID} name="Sofía Ramírez" action={action} />);
    expect(screen.getByRole("heading", { name: "Retirar a Sofía Ramírez" })).toBeInTheDocument();
    expect(screen.getByText(/Sus documentos se eliminan de inmediato/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Retirar deportista" }));
    expect(screen.getByLabelText("Motivo")).toHaveAccessibleDescription(PROFILE_MESSAGES.reasonKindRequired);
    expect(screen.getByLabelText("Escribe RETIRAR para confirmar")).toHaveAccessibleDescription(
      PROFILE_MESSAGES.confirmationRequired,
    );
    expect(action).not.toHaveBeenCalled();

    // "Otro" reveals its required free text.
    expect(screen.queryByLabelText("¿Cuál es el motivo?")).toBeNull();
    fireEvent.change(screen.getByLabelText("Motivo"), { target: { value: "other" } });
    fireEvent.change(screen.getByLabelText("Escribe RETIRAR para confirmar"), {
      target: { value: "RETIRAR" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Retirar deportista" }));
    expect(screen.getByLabelText("¿Cuál es el motivo?")).toHaveAccessibleDescription(
      PROFILE_MESSAGES.reasonRequired,
    );
    expect(action).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText("¿Cuál es el motivo?"), { target: { value: "Se mudó" } });
    fireEvent.click(screen.getByRole("button", { name: "Retirar deportista" }));
    await waitFor(() => expect(push).toHaveBeenCalledWith(`/admin/deportistas/${ID}`));
    expect(action).toHaveBeenCalledWith({ reasonKind: "other", reasonText: "Se mudó", confirmation: "RETIRAR" });
    expect(success).toHaveBeenCalledWith("La deportista quedó Retirada");
  });
});

describe("InactivateForm (S10 reason list)", () => {
  it("offers the designed reasons and sends a listed one without free text", async () => {
    const action = vi.fn(async () => ({ status: "saved" as const }));
    render(<InactivateForm athleteId={ID} name="Sofía Ramírez" action={action} />);
    const select = screen.getByLabelText("Motivo");
    expect(within(select).getAllByRole("option").map((option) => option.textContent)).toEqual([
      "Selecciona un motivo",
      "Lesión",
      "Cambio de ciudad",
      "Motivos económicos",
      "Cambio de academia",
      "Otro",
    ]);
    fireEvent.change(select, { target: { value: "injury" } });
    expect(screen.queryByLabelText("¿Cuál es el motivo?")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Pasar a Inactiva" }));
    await waitFor(() => expect(success).toHaveBeenCalledWith("La deportista quedó Inactiva"));
    expect(action).toHaveBeenCalledWith({ reasonKind: "injury", reasonText: "" });
  });
});

describe("ReactivateForm ('deportista reactivar')", () => {
  it("does not claim documents are kept for a retired athlete", () => {
    render(
      <ReactivateForm athleteId={ID} name="Sofía Ramírez" status="retired" reason="Cambio de ciudad" action={noop} />,
    );
    expect(screen.getByText("Se restablece el acceso. Sus pagos siguen igual.")).toBeInTheDocument();
    expect(screen.queryByText(/documentos/)).toBeNull();
    expect(screen.getByText("Motivo del retiro")).toBeInTheDocument();
    expect(screen.getByText("Cambio de ciudad")).toBeInTheDocument();
  });

  it("keeps the designed text for an inactive athlete and shows a conflict", async () => {
    const action = vi.fn(async () => ({ status: "conflict" as const }));
    render(
      <ReactivateForm athleteId={ID} name="Sofía Ramírez" status="inactive" reason="Lesión" action={action} />,
    );
    expect(screen.getByText("Se restablece el acceso. Sus pagos y documentos siguen igual.")).toBeInTheDocument();
    expect(screen.getByText("Motivo de la inactivación")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Reactivar" }));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent(PROFILE_CONFLICT));
    expect(push).not.toHaveBeenCalled();
  });
});

describe("ChangeEnrollmentForm ('deportista cambiar nivel', S10 'Aplica desde')", () => {
  it("requires 'Aplica desde' and sends it with the change", async () => {
    const action = vi.fn(async () => ({ status: "saved" as const }));
    render(
      <ChangeEnrollmentForm athleteId={ID} current={{ modality: "competitive", level: 2 }} action={action} />,
    );
    expect(screen.getByLabelText("Nivel actual")).toHaveValue("Nivel 2");
    const date = screen.getByLabelText("Aplica desde");
    expect(date).toHaveAttribute("type", "date");
    expect(date).toHaveValue("");
    fireEvent.change(screen.getByLabelText("Nuevo nivel"), { target: { value: "4" } });
    fireEvent.click(screen.getByRole("button", { name: "Guardar cambio" }));
    expect(date).toHaveAccessibleDescription(PROFILE_MESSAGES.effectiveFromRequired);
    expect(action).not.toHaveBeenCalled();

    fireEvent.change(date, { target: { value: "2020-01-15" } });
    fireEvent.click(screen.getByRole("button", { name: "Guardar cambio" }));
    await waitFor(() => expect(push).toHaveBeenCalledWith(`/admin/deportistas/${ID}?tab=plan`));
    expect(action).toHaveBeenCalledWith({ modality: "competitive", level: "4", effectiveFrom: "2020-01-15" });
  });

  it("rejects a date before the registration date with its message (S11)", () => {
    const action = vi.fn(async () => ({ status: "saved" as const }));
    render(
      <ChangeEnrollmentForm
        athleteId={ID}
        current={{ modality: "competitive", level: 2 }}
        registeredOn="2019-06-01"
        action={action}
      />,
    );
    const date = screen.getByLabelText("Aplica desde");
    expect(date).toHaveAttribute("min", "2019-06-01");
    fireEvent.change(screen.getByLabelText("Nuevo nivel"), { target: { value: "4" } });
    fireEvent.change(date, { target: { value: "2019-05-31" } });
    fireEvent.click(screen.getByRole("button", { name: "Guardar cambio" }));
    expect(date).toHaveAccessibleDescription("La fecha no puede ser anterior al alta de la deportista: 1 de junio de 2019.");
    expect(action).not.toHaveBeenCalled();
  });

  it("maps duplicate to the modality field", async () => {
    const action = vi.fn(async () => ({ status: "duplicate" as const }));
    render(
      <ChangeEnrollmentForm athleteId={ID} current={{ modality: "competitive", level: 2 }} action={action} />,
    );
    fireEvent.change(screen.getByLabelText("Modalidad"), { target: { value: "recreational" } });
    expect(screen.queryByLabelText("Nuevo nivel")).toBeNull();
    fireEvent.change(screen.getByLabelText("Aplica desde"), { target: { value: "2999-01-01" } });
    fireEvent.click(screen.getByRole("button", { name: "Guardar cambio" }));
    await waitFor(() =>
      expect(screen.getByLabelText("Modalidad")).toHaveAccessibleDescription(PROFILE_MESSAGES.enrollmentDuplicate),
    );
    expect(action).toHaveBeenCalledWith({ modality: "recreational", level: "", effectiveFrom: "2999-01-01" });
  });
});

describe("Group of an athlete (ADR-0037 L59)", () => {
  const ASSIGN = "/admin/deportistas/00000000-0000-4000-8000-0000000000bb/grupo?inscripcion=e1";

  it("shows the designed Grupo row in Datos", () => {
    renderProfile({}, "datos", [group]);
    expect(screen.getByText("Nivel 2 tarde · Martes y jueves · 16:00")).toBeInTheDocument();
  });

  it("changes it from Plan y nivel, or assigns one when she has none", () => {
    const { unmount } = renderProfile({}, "plan", [group]);
    expect(screen.getByRole("link", { name: "Cambiar grupo de Nivel 2 · Gimnasia artística" })).toHaveAttribute(
      "href",
      ASSIGN,
    );
    unmount();
    renderProfile({}, "plan", [{ ...group, levels: [1, 3], recreational: true }]);
    expect(screen.getByText("Sin grupo")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Asignar grupo de Nivel 2 · Gimnasia artística" })).toHaveAttribute(
      "href",
      ASSIGN,
    );
  });

  it("asks for a group, saves it and goes back to the profile", async () => {
    const GROUP_ID = "5f1d3c2a-6b4e-4c1d-9a7b-2e5f6a7b8c9d";
    const action = vi.fn(async (): Promise<ProfileActionResult> => ({ status: "saved" }));
    render(
      <AthleteGroupForm
        athleteId={ID}
        scope={{ disciplineId: "d1", modality: "competitive", level: 2 }}
        groups={[{ ...group, id: GROUP_ID }]}
        currentGroupId=""
        action={action}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Guardar grupo" }));
    expect(screen.getByLabelText("Grupo", { selector: "select" })).toHaveAccessibleDescription(/^Elige el grupo\./);
    expect(action).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("Grupo", { selector: "select" }), { target: { value: GROUP_ID } });
    fireEvent.click(screen.getByRole("button", { name: "Guardar grupo" }));
    await waitFor(() => expect(success).toHaveBeenCalledWith(GROUP_SAVED));
    expect(action).toHaveBeenCalledExactlyOnceWith({ groupId: GROUP_ID });
    expect(push).toHaveBeenCalledWith(`/admin/deportistas/${ID}?tab=plan`);
  });
});
