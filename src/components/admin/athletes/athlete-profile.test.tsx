import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const push = vi.fn();
const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, refresh }) }));
const success = vi.fn();
vi.mock("sonner", () => ({ toast: { success: (message: string) => success(message) } }));

import type { AthleteProfile } from "@/lib/athletes/profile";
import { PROFILE_MESSAGES } from "@/lib/athletes/profile-schema";

import { AthleteProfileView } from "./athlete-profile";
import { ChangeEnrollmentForm } from "./profile-forms";
import { ReactivateForm, RetireForm } from "./status-forms";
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
  enrollments: [
    {
      id: "e1",
      disciplineId: "d1",
      discipline: "Gimnasia artística",
      modality: "competitive",
      level: 2,
    },
  ],
};

const noop = vi.fn(async () => ({ status: "saved" as const }));

beforeEach(() => {
  push.mockReset();
  refresh.mockReset();
  success.mockReset();
});

function renderProfile(overrides: Partial<AthleteProfile> = {}, tab: "datos" | "plan" = "datos") {
  return render(
    <AthleteProfileView
      profile={{ ...profile, ...overrides }}
      name="Sofía Ramírez"
      tab={tab}
      disciplines={[{ id: "d1", name: "Gimnasia artística" }]}
      updateDetails={noop}
      addEnrollment={noop}
    />,
  );
}

describe("AthleteProfileView (S8, 'deportista perfil')", () => {
  it("shows the header chips and only the Datos and Plan y nivel tabs", () => {
    renderProfile();
    const chips = screen.getByRole("list", { name: "Estado y plan" });
    expect(within(chips).getAllByRole("listitem").map((item) => item.textContent)).toEqual([
      "Activa",
      "Nivel 2",
      "Gimnasia artística",
    ]);
    const tabs = screen.getByRole("navigation", { name: "Secciones del perfil" });
    expect(within(tabs).getAllByRole("link").map((link) => link.textContent)).toEqual([
      "Datos",
      "Plan y nivel",
    ]);
    expect(within(tabs).getByRole("link", { name: "Datos" })).toHaveAttribute("aria-current", "page");
    for (const absent of ["Pagos", "Asistencia", "Salud", "Documentos", "Términos", "Personalizados"]) {
      expect(screen.queryByRole("link", { name: absent })).toBeNull();
    }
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

  it("shows the reason and Reactivar for a retired athlete", () => {
    renderProfile({ status: "retired", statusReason: "Se mudó" });
    const datos = screen.getByRole("region", { name: "Datos" });
    expect(datos).toHaveTextContent("Motivo del retiro");
    expect(datos).toHaveTextContent("Se mudó");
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

describe("RetireForm ('deportista retiro')", () => {
  it("warns about documents and requires the reason and RETIRAR", async () => {
    const action = vi.fn(async () => ({ status: "saved" as const }));
    render(<RetireForm athleteId={ID} name="Sofía Ramírez" action={action} />);
    expect(screen.getByRole("heading", { name: "Retirar a Sofía Ramírez" })).toBeInTheDocument();
    expect(screen.getByText(/Sus documentos se eliminan de inmediato/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Retirar deportista" }));
    expect(screen.getByLabelText("Motivo")).toHaveAccessibleDescription(PROFILE_MESSAGES.reasonRequired);
    expect(screen.getByLabelText("Escribe RETIRAR para confirmar")).toHaveAccessibleDescription(
      PROFILE_MESSAGES.confirmationRequired,
    );
    expect(action).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText("Motivo"), { target: { value: "Se mudó" } });
    fireEvent.change(screen.getByLabelText("Escribe RETIRAR para confirmar"), {
      target: { value: "RETIRAR" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Retirar deportista" }));
    await waitFor(() => expect(push).toHaveBeenCalledWith(`/admin/deportistas/${ID}`));
    expect(action).toHaveBeenCalledWith({ reason: "Se mudó", confirmation: "RETIRAR" });
    expect(success).toHaveBeenCalledWith("La deportista quedó Retirada");
  });
});

describe("ReactivateForm ('deportista reactivar')", () => {
  it("does not claim documents are kept for a retired athlete", () => {
    render(
      <ReactivateForm athleteId={ID} name="Sofía Ramírez" status="retired" reason="Se mudó" action={noop} />,
    );
    expect(screen.getByText("Se restablece el acceso. Sus pagos siguen igual.")).toBeInTheDocument();
    expect(screen.queryByText(/documentos/)).toBeNull();
    expect(screen.getByText("Motivo del retiro")).toBeInTheDocument();
    expect(screen.getByText("Se mudó")).toBeInTheDocument();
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

describe("ChangeEnrollmentForm ('deportista cambiar nivel')", () => {
  it("shows the current level and maps duplicate to the modality field", async () => {
    const action = vi.fn(async () => ({ status: "duplicate" as const }));
    render(
      <ChangeEnrollmentForm athleteId={ID} current={{ modality: "competitive", level: 2 }} action={action} />,
    );
    expect(screen.getByLabelText("Nivel actual")).toHaveValue("Nivel 2");
    expect(screen.queryByLabelText("Aplica desde")).toBeNull();
    fireEvent.change(screen.getByLabelText("Modalidad"), { target: { value: "recreational" } });
    expect(screen.queryByLabelText("Nuevo nivel")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Guardar cambio" }));
    await waitFor(() =>
      expect(screen.getByLabelText("Modalidad")).toHaveAccessibleDescription(PROFILE_MESSAGES.enrollmentDuplicate),
    );
    expect(action).toHaveBeenCalledWith({ modality: "recreational", level: "" });
  });
});
