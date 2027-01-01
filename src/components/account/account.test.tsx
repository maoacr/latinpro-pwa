import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { Activity } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { push, refresh, success } = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn(), success: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, refresh }), redirect: vi.fn() }));
vi.mock("sonner", () => ({ toast: { success, error: vi.fn() } }));
vi.mock("@/app/mi-cuenta/actions", () => ({
  saveOwnPhotoAction: vi.fn(),
  removeOwnPhotoAction: vi.fn(),
  saveSectionAction: vi.fn(),
  saveStaffAction: vi.fn(),
}));
vi.mock("@/app/notificaciones/actions", () => ({}));

import { CLUB_TAG } from "@/components/forms/words";
import { CHANGE_TITLE, waitingText } from "@/components/guardians/words";
import { STATE_TEXT } from "@/components/image-use/words";
import { LEAVE_TITLE } from "@/components/leave-guard";
import { HEALTH_NOTE } from "@/components/onboarding/health-fields";
import type { AccountResult } from "@/lib/accounts/account-schema";
import type { Account } from "@/lib/accounts/my-account";
import { alertsSeen } from "@/lib/actions/test-support";
import { toHealthData } from "@/lib/health/health-data";
import type { DataContext } from "@/lib/onboarding/personal-data";
import { EMPTY_STEP_VALUES, MESSAGES } from "@/lib/onboarding/schema";

import { CHANGED_TEXT, GUARDIAN_CHANGE_TEXT, LOAD_CURRENT, SAVED, SAVE_ERROR } from "./account-form";
import { NOTHING_ASKED } from "./documents-link";
import { AthleteAccountView, AthleteDataCard, MISSING, NO_HEALTH, SORT_EARLIER } from "./athlete-account";
import { PRIVACY_NOTE } from "./header-card";
import { GUARDIAN_NOTE, SectionForm, type SectionData, mismatchNote } from "./section-form";
import { SIGN_IN_NOTE } from "./sign-in-card";
import { StaffAccountView } from "./staff-account";
import { StaffForm } from "./staff-form";
import { NO_PHONE, REVIEW_NOTE } from "./words";

const account: Account = {
  names: { firstName: "Sofía", secondName: null, firstSurname: "Ramírez", secondSurname: "Gómez" },
  initials: "SR",
  photoUrl: null,
  username: "sofiaramirez",
  docType: "TI",
  docNumber: "1072345678",
  phone: null,
  training: ["Nivel 2 · Gimnasia artística", "Porras"],
  leads: [],
};
const profile = { ...account.names, docType: account.docType, docNumber: account.docNumber };
const main = { name: "Marta Gómez Ruiz", relationship: "Madre", phone: "3100000001" };
const context: DataContext = {
  isMinor: true,
  profile,
  values: {
    ...EMPTY_STEP_VALUES,
    identidad: { secondName: "", secondSurname: "Gómez", birthDate: "2014-03-14" },
    contacto: {
      ...EMPTY_STEP_VALUES.contacto,
      roadType: "other",
      addressOther: "Vereda La Aguadita",
      neighborhood: "Centro",
      city: "Fusagasugá",
    },
    emergencia: { ...EMPTY_STEP_VALUES.emergencia, emergencyPhone: "3200000003" },
    salud: { ...EMPTY_STEP_VALUES.salud, bloodType: "O+", allergies: "Penicilina" },
  },
  complete: { identidad: true, contacto: true, acudiente: true, emergencia: true, salud: true },
  isPreloaded: false,
  health: { ...toHealthData(null), bloodType: "O+", allergies: "Penicilina" },
  guardians: { main, second: null },
  emergencyName: "Pedro Ramírez",
  seen: { identidad: null, contacto: null, acudiente: null, emergencia: null, salud: null },
};
const TODAY = "2026-12-31";

beforeEach(() => vi.clearAllMocks());

describe("'Mi cuenta' of the athlete (ADR-0035)", () => {
  it("shows her, her data by sections, her documents and how she signs in; never an email", () => {
    const { container } = render(<AthleteAccountView account={account} context={context} nextGuardian={null} image={{ answer: "yes", answeredBy: "guardian" }} documents={[]} today={TODAY} />);
    expect(screen.getByRole("heading", { name: "Sofía Ramírez" })).toBeInTheDocument();
    expect(screen.getByText("Porras")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Agregar foto" })).toBeInTheDocument();
    expect(screen.getByText(PRIVACY_NOTE)).toBeInTheDocument();

    const data = within(screen.getByRole("region", { name: "Tus datos" }));
    const rows = data.getAllByRole("listitem").map((row) => row.textContent);
    expect(rows).toEqual([
      `Nombre${CLUB_TAG}Sofía Ramírez Gómez`,
      `Documento${CLUB_TAG}Tarjeta de identidad · 1072345678`,
      "IdentidadFecha de nacimiento: 14 de marzo de 2014",
      `Contacto${NO_PHONE}Vereda La AguaditaCentro, Fusagasugá`,
      "AcudienteMarta Gómez Ruiz · Madre · 310 000 0001",
      "Contacto de emergenciaPedro Ramírez · 320 000 0003",
      "Salud (opcional)Tipo de sangre: O+Alergias: Penicilina",
    ]);
    expect(data.getByRole("link", { name: "Editar Contacto" })).toHaveAttribute("href", "/deportista/mi-cuenta/contacto");
    expect(screen.getByRole("link", { name: /Mis documentos/ })).toHaveAttribute("href", "/deportista/documentos");

    const permission = within(screen.getByRole("region", { name: "Permisos" })).getByRole("link");
    expect(permission).toHaveAttribute("href", "/deportista/documentos/fotos-y-videos");
    expect(permission).toHaveTextContent(`Fotos y videosCon permiso${STATE_TEXT.athlete.yes}`);

    const access = within(screen.getByRole("region", { name: "Datos de ingreso" }));
    expect(access.getByText("sofiaramirez")).toBeInTheDocument();
    expect(access.getByText(SIGN_IN_NOTE)).toBeInTheDocument();
    expect(access.queryByRole("link")).toBeNull();
    expect(container.textContent).not.toMatch(/correo|@/i);
  });

  it("another main guardian who has to accept opens from here (L102)", () => {
    render(<AthleteDataCard context={context} nextGuardian="Carlos Ramírez" today={TODAY} />);
    const row = screen.getByRole("link", { name: `Abrir ${CHANGE_TITLE}` });
    expect(row).toHaveAttribute("href", "/bienvenida/acudiente");
    expect(screen.getByText(waitingText("Carlos Ramírez"))).toBeInTheDocument();
    expect(screen.getByText("Marta Gómez Ruiz · Madre · 310 000 0001")).toBeInTheDocument();
  });

  it("an adult has no guardian; what is missing says so", () => {
    const { rerender } = render(
      <AthleteDataCard context={{ ...context, isMinor: false, health: toHealthData(null) }} nextGuardian={null} today={TODAY} />,
    );
    expect(screen.queryByText("Acudiente")).toBeNull();
    expect(screen.getByText(NO_HEALTH)).toBeInTheDocument();
    // Born in 2014 and marked as an adult: the academy has to look at it.
    expect(screen.getByText(REVIEW_NOTE)).toBeInTheDocument();
    rerender(<AthleteDataCard context={{ ...context, guardians: { main: null, second: null } }} nextGuardian={null} today={TODAY} />);
    expect(screen.getByText(MISSING)).toBeInTheDocument();
    expect(screen.queryByText(REVIEW_NOTE)).toBeNull();
  });
});

describe("her health in 'Mi cuenta' (L104)", () => {
  const healthRow = (health: Partial<DataContext["health"]>) => {
    render(<AthleteDataCard context={{ ...context, health: { ...toHealthData(null), ...health } }} nextGuardian={null} today={TODAY} />);
    return screen.getByRole("link", { name: "Editar Salud (opcional)" });
  };

  it("has each injury with its date", () => {
    const injuries = [{ name: "Esguince de tobillo", date: "2026-10" }, { name: "Fractura de muñeca", date: "2024" }];
    expect(healthRow({ injuries, medicalConditions: "Asma" })).toHaveTextContent(
      "Salud (opcional)Lesiones: Esguince de tobillo (octubre de 2026), Fractura de muñeca (2024)Condiciones médicas: Asma",
    );
  });

  it("keeps what she wrote before, and asks her to sort it", () => {
    const row = healthRow({ earlierText: "Asma" });
    expect(row).toHaveTextContent("Condiciones o lesiones: Asma");
    expect(row).toHaveTextContent(SORT_EARLIER);
  });
});

const fill = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const submit = () => act(async () => void fireEvent.click(screen.getByRole("button", { name: "Guardar" })));

function setup(data: SectionData, result: AccountResult = { status: "saved" }) {
  const saveAction = vi.fn(async () => result);
  const screenOf = (now: SectionData, mode: "visible" | "hidden" = "visible") => (
    <Activity mode={mode}>
      <SectionForm data={now} saveAction={saveAction} />
    </Activity>
  );
  const { rerender } = render(screenOf(data));
  return { saveAction, show: (now: SectionData, mode?: "visible" | "hidden") => rerender(screenOf(now, mode)) };
}

const identity: SectionData = { section: "identidad", seen: null, values: context.values.identidad, profile, isMinor: true };
const health: SectionData = { section: "salud", seen: null, values: context.values.salud, birthDate: "2014-03-14" };
const guardian = {
  section: "acudiente" as const,
  values: { ...EMPTY_STEP_VALUES.acudiente, phone: main.phone },
  main,
  isWaiting: false,
  seen: { phone: main.phone },
} satisfies SectionData;

describe("forms of the athlete", () => {
  it("identity: the registered names are read-only, the missing one can be filled in", async () => {
    const { saveAction } = setup(identity);
    expect(screen.getByLabelText("Primer nombre")).toHaveAttribute("readonly");
    expect(screen.getByLabelText("Segundo apellido")).toHaveAttribute("readonly");
    expect(screen.getByLabelText("N.º de documento")).toHaveAttribute("readonly");
    fill("Segundo nombre", "Lucía");
    await submit();
    expect(saveAction).toHaveBeenCalledWith("identidad", {
      secondName: "Lucía",
      secondSurname: "Gómez",
      birthDate: "2014-03-14",
    }, null);
    expect(success).toHaveBeenCalledWith(SAVED, { description: undefined });
    expect(push).toHaveBeenCalledWith("/deportista/mi-cuenta");
  });

  it("identity: says that a date against her mark of minor will be reviewed, before and after saving", async () => {
    setup(identity);
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
    fill("Fecha de nacimiento", "1999-05-01");
    expect(screen.getByRole("status")).toHaveTextContent(mismatchNote(true));
    await submit();
    expect(success).toHaveBeenCalledWith(SAVED, { description: REVIEW_NOTE });
  });

  it("identity: the birth date cannot be left empty", async () => {
    const { saveAction } = setup(identity);
    fill("Fecha de nacimiento", "");
    await submit();
    expect(
      within(screen.getByRole("alert")).getByRole("link", { name: `Fecha de nacimiento: ${MESSAGES.birthDateRequired}` }),
    ).toBeInTheDocument();
    expect(saveAction).not.toHaveBeenCalled();
  });

  it("guardian: who accepted the terms only changes her phone", async () => {
    const { saveAction } = setup(guardian);
    expect(screen.getByLabelText("Nombre")).toHaveValue(main.name);
    expect(screen.getByLabelText("Nombre")).toHaveAttribute("readonly");
    expect(screen.queryByLabelText("Primer nombre")).toBeNull();
    expect(screen.getByText(GUARDIAN_NOTE)).toBeInTheDocument();
    fill("Celular", "311 111 1111");
    await submit();
    // The guardian wrote her own name when she accepted the terms: it is not "Cargado por el club".
    expect(screen.queryByText(CLUB_TAG)).toBeNull();
    expect(saveAction).toHaveBeenCalledWith("acudiente", expect.objectContaining({ phone: "311 111 1111" }), guardian.seen);
  });

  it("guardian: adds a second one, with its errors", async () => {
    const { saveAction } = setup(guardian);
    fireEvent.click(screen.getByRole("button", { name: "Agregar segundo acudiente" }));
    await submit();
    expect(screen.getByRole("link", { name: /^Primer nombre del segundo acudiente/ })).toBeInTheDocument();
    expect(saveAction).not.toHaveBeenCalled();
  });

  it("guardian: while another main one has to accept, the second one cannot be added, only the phone changed (L102)", async () => {
    const { saveAction } = setup({ ...guardian, isWaiting: true });
    expect(screen.getByText(GUARDIAN_CHANGE_TEXT)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Agregar segundo acudiente" })).toBeNull();
    fill("Celular", "311 111 1111");
    await submit();
    expect(saveAction).toHaveBeenCalledWith("acudiente", expect.objectContaining({ phone: "311 111 1111" }), guardian.seen);
  });

  it("guardian: if the change was asked for with the form open, she keeps what she wrote and reads why", async () => {
    setup(guardian, { status: "guardian-change" });
    fill("Celular", "311 111 1111");
    await submit();
    expect(screen.getByRole("alert")).toHaveTextContent(GUARDIAN_CHANGE_TEXT);
    expect(screen.getByLabelText("Celular")).toHaveValue("311 111 1111");
  });

  it("guardian: without a main one, asks for all of it", () => {
    setup({ ...guardian, main: null } as SectionData);
    expect(screen.getByLabelText("Primer nombre")).toHaveValue("");
    expect(screen.queryByText(GUARDIAN_NOTE)).toBeNull();
  });

  it("health: says who sees it, and can be emptied", async () => {
    const { saveAction } = setup(health);
    expect(screen.getByText(HEALTH_NOTE)).toBeInTheDocument();
    fill("Alergias", "");
    fill("Tipo de sangre", "");
    await submit();
    expect(saveAction).toHaveBeenCalledWith("salud", EMPTY_STEP_VALUES.salud, null);
  });

  it("a failure keeps what she wrote and says so; a success never shows an alert", async () => {
    const { saveAction } = setup(health, { status: "error" });
    fill("EPS", "EPS Nueva");
    await submit();
    expect(screen.getByRole("alert")).toHaveTextContent(SAVE_ERROR);
    expect(screen.getByLabelText("EPS")).toHaveValue("EPS Nueva");
    expect(push).not.toHaveBeenCalled();

    saveAction.mockResolvedValue({ status: "saved" });
    fireEvent.click(screen.getByRole("button", { name: "Guardar" }));
    const alerts = alertsSeen();
    await act(async () => {});
    expect(push).toHaveBeenCalled();
    expect(alerts()).toEqual([]);
  });

  it("somebody saved the same data in the meantime: she keeps what she wrote until she loads it", async () => {
    const { show } = setup(guardian, { status: "changed" });
    fill("Celular", "311 111 1111");
    await submit();
    expect(screen.getByRole("alert")).toHaveTextContent(CHANGED_TEXT);
    expect(screen.getByLabelText("Celular")).toHaveValue("311 111 1111");
    expect(push).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: LOAD_CURRENT }));
    expect(refresh).toHaveBeenCalled();
    const phone = "3200000000";
    show({ ...guardian, values: { ...guardian.values, phone }, seen: { phone } } as SectionData);
    expect(screen.getByLabelText("Celular")).toHaveValue(phone);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("asks before leaving with changes, and not after saving", async () => {
    setup(health);
    const cancel = screen.getByRole("link", { name: "Cancelar" });
    cancel.addEventListener("click", (event) => event.preventDefault());
    fireEvent.click(cancel);
    expect(screen.queryByRole("alertdialog")).toBeNull();

    fill("EPS", "EPS Nueva");
    fireEvent.click(cancel);
    const dialog = await screen.findByRole("alertdialog", { name: LEAVE_TITLE });
    fireEvent.click(within(dialog).getByRole("button", { name: "Seguir editando" }));
    await submit();
    fireEvent.click(cancel);
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it("opened again, starts from what is saved: not from what was left, nor from an older copy", async () => {
    const { show } = setup(health);
    fill("EPS", "Sin guardar");
    show(health, "hidden");
    show(health);
    expect(screen.getByLabelText("EPS")).toHaveValue("");
    // The new data can arrive after the screen is on view again.
    show({ ...health, values: { ...health.values, eps: "EPS Guardada" } } as SectionData);
    expect(screen.getByLabelText("EPS")).toHaveValue("EPS Guardada");
  });
});

describe("'Mi cuenta' of a coach and an admin (ADR-0035)", () => {
  const staff = { ...account, docType: "CC" as const, training: [], phone: "3001234567" };

  it("a coach: the academy keeps her name; she edits her phone", () => {
    render(<StaffAccountView role="coach" account={staff} />);
    expect(screen.getAllByRole("link").map((link) => [link.textContent, link.getAttribute("href")])).toEqual([
      ["Celular300 123 4567", "/entrenador/mi-cuenta/datos"],
    ]);
    expect(screen.getByRole("button", { name: "Agregar foto" })).toBeInTheDocument();
    expect(screen.getByText(SIGN_IN_NOTE)).toBeInTheDocument();
  });

  it("a coach has her documents like an athlete, with how many are missing, and what she leads", () => {
    const pending = { requestId: "r1", name: "Hoja de vida", requested: true, document: null };
    const { rerender } = render(
      <StaffAccountView role="coach" account={{ ...staff, leads: ["Gimnasia artística", "Porras"] }} documents={[pending]} />,
    );
    const link = screen.getByRole("link", { name: /Mis documentos/ });
    expect(link).toHaveAttribute("href", "/entrenador/documentos");
    expect(link).toHaveTextContent("Te falta 1 documento.");
    expect(screen.getByText("Gimnasia artística · Porras")).toBeInTheDocument();

    rerender(<StaffAccountView role="coach" account={staff} documents={[]} />);
    expect(screen.getByRole("link", { name: /Mis documentos/ })).toHaveTextContent(NOTHING_ASKED);
  });

  it("an admin edits her name too, and has no documents to deliver", () => {
    render(<StaffAccountView role="admin" account={{ ...staff, phone: null }} />);
    expect(screen.getAllByRole("link").map((link) => link.textContent)).toEqual([
      "NombreSofía Ramírez Gómez",
      `Celular${NO_PHONE}`,
    ]);
  });

  it("the form follows the same rule", async () => {
    const saveAction = vi.fn(async (): Promise<AccountResult> => ({ status: "saved" }));
    const { rerender } = render(<StaffForm role="coach" {...staff} saveAction={saveAction} />);
    expect(screen.getByLabelText("Primer nombre")).toHaveAttribute("readonly");
    expect(screen.getByLabelText("Segundo nombre")).not.toHaveAttribute("readonly");
    fill("Celular", "123");
    await submit();
    expect(screen.getByLabelText("Celular")).toHaveAccessibleDescription(new RegExp(MESSAGES.phoneInvalid));

    rerender(<StaffForm key="admin" role="admin" {...staff} saveAction={saveAction} />);
    fill("Primer nombre", "Ana");
    await submit();
    expect(saveAction).toHaveBeenCalledWith({
      firstName: "Ana",
      secondName: "",
      firstSurname: "Ramírez",
      secondSurname: "Gómez",
      phone: "3001234567",
    });
    expect(push).toHaveBeenCalledWith("/admin/mi-cuenta");
  });
});
