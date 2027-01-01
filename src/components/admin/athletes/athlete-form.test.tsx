import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { Activity } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", async (original) => ({ ...(await original<object>()), toast }));

import { NO_ADDITIONAL_DATA } from "@/lib/athletes/additional-data";
import type { CreateAthleteAction } from "@/lib/athletes/schema";

import type { GroupOption } from "@/lib/groups/options";

import { AthleteForm, SERVER_ERROR } from "./athlete-form";
import { ADDITIONAL_TITLE, minorHint } from "./additional-data-fields";
import { NO_GROUPS_HINT, NO_GROUP_HINT } from "./group-field";

// The Radix checkbox measures itself; jsdom has no ResizeObserver.
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

const GYM = { id: "8f1d3c2a-6b4e-4c1d-9a7b-2e5f6a7b8c9d", name: "Gimnasia artística", hasLevels: true };
const CHEER = { id: "4f1d3c2a-6b4e-4c1d-9a7b-2e5f6a7b8c9d", name: "Porras", hasLevels: false };

const GROUPS: GroupOption[] = [
  {
    id: "5f1d3c2a-6b4e-4c1d-9a7b-2e5f6a7b8c9d",
    name: "Nivel 2 tarde",
    disciplineId: GYM.id,
    levels: [2],
    recreational: false,
    slots: [
      { weekday: 2, startsAt: "16:00", endsAt: "17:30" },
      { weekday: 4, startsAt: "16:00", endsAt: "17:30" },
    ],
  },
  { id: "g3", name: "Nivel 3", disciplineId: GYM.id, levels: [3], recreational: false, slots: [] },
  { id: "g0", name: "Prenivel", disciplineId: GYM.id, levels: [0], recreational: false, slots: [] },
  { id: "gp", name: "Porras", disciplineId: CHEER.id, levels: [], recreational: true, slots: [] },
];

function setup(action: CreateAthleteAction = vi.fn()) {
  render(<AthleteForm disciplines={[GYM, CHEER]} groups={GROUPS} action={action} />);
  return action;
}

const field = (label: string) => screen.getByLabelText(label, { exact: true });

function fill(label: string, value: string) {
  fireEvent.change(field(label), { target: { value } });
}

async function submit() {
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Crear deportista" }));
  });
}

function fillRequired() {
  fill("Primer nombre", "Sofía");
  fill("Primer apellido", "Ramírez");
  fill("Número de documento", "1023456789");
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("AthleteForm (S7, 'Admin · … · deportista crear')", () => {
  it("asks only for the ADR fields: no email, the rest closed, second surname optional", () => {
    setup();
    for (const label of [
      "Primer nombre",
      "Segundo nombre",
      "Primer apellido",
      "Segundo apellido",
      "Tipo de documento",
      "Número de documento",
      "Usuario de acceso",
      "Es adulta",
      "Disciplina",
      "Modalidad",
    ]) {
      expect(field(label)).toBeInTheDocument();
    }
    expect(screen.queryByLabelText(/correo|fecha de nacimiento|celular/i)).toBeNull();
    expect(screen.queryByText(/@/)).toBeNull();
    expect(field("Primer nombre")).toHaveAttribute("aria-required", "true");
    expect(field("Segundo apellido")).not.toHaveAttribute("aria-required");
    expect(screen.getAllByText("Obligatorio")).toHaveLength(4);
  });

  it("offers CC, TI and RC and only the given (active) disciplines", () => {
    setup();
    expect(
      within(field("Tipo de documento")).getAllByRole("option").map((o) => o.textContent),
    ).toEqual(["CC · Cédula de ciudadanía", "TI · Tarjeta de identidad", "RC · Registro civil"]);
    expect(
      within(field("Disciplina")).getAllByRole("option").map((o) => o.textContent),
    ).toEqual(["Elige la disciplina", "Gimnasia artística", "Porras"]);
  });

  it("starts with Es adulta unchecked", () => {
    setup();
    expect(field("Es adulta")).toHaveAttribute("aria-checked", "false");
  });

  it("previews the generated username", async () => {
    setup();
    fill("Primer nombre", "María");
    fill("Primer apellido", "De la Cruz");
    fill("Segundo apellido", "Peña");
    await waitFor(() => expect(field("Usuario de acceso")).toHaveValue("mariadelacruzp"));
  });

  it("shows inline errors and a linked summary on submit, without calling the action", async () => {
    const action = setup();
    await submit();

    const summary = screen.getByRole("alert");
    expect(summary).toHaveTextContent("Revisa los campos marcados:");
    expect(within(summary).getByRole("link", { name: /Primer nombre: Escribe el primer nombre\./ }))
      .toHaveAttribute("href", `#${field("Primer nombre").id}`);
    expect(field("Primer apellido")).toHaveAttribute("aria-invalid", "true");
    expect(field("Primer apellido")).toHaveAccessibleDescription("Escribe el primer apellido.");
    expect(field("Número de documento")).toHaveAccessibleDescription(
      "Escribe el número de documento.",
    );
    expect(action).not.toHaveBeenCalled();
  });

  it("correcting a field keeps her in it: only sending the form goes to the summary", async () => {
    setup();
    await submit();
    const summary = document.activeElement;
    expect(summary).toHaveTextContent("Primer nombre");
    act(() => field("Primer nombre").focus());
    fill("Primer nombre", "S");
    expect(field("Primer nombre")).toHaveFocus();
    await submit();
    expect(summary).toHaveFocus();
  });

  it("requires the level for competitive", async () => {
    const action = setup();
    fillRequired();
    fill("Disciplina", GYM.id);
    fill("Modalidad", "competitive");
    await submit();
    expect(field("Nivel")).toHaveAccessibleDescription("Elige el nivel.");
    expect(action).not.toHaveBeenCalled();
  });

  it("asks only the group for Porras, and offers the Prenivel groups (L65)", () => {
    setup();
    const groups = () => within(field("Grupo")).getAllByRole("option").map((option) => option.textContent);
    fill("Disciplina", CHEER.id);
    expect(screen.queryByLabelText("Modalidad")).toBeNull();
    expect(screen.queryByLabelText("Nivel")).toBeNull();
    expect(groups()).toEqual(["Elige el grupo", expect.stringContaining("Porras")]);

    fill("Disciplina", GYM.id);
    expect(field("Modalidad")).toHaveValue("");
    fill("Modalidad", "competitive");
    fill("Nivel", "0");
    expect(groups()).toEqual(["Elige el grupo", expect.stringContaining("Prenivel")]);
  });

  it("offers the groups of the chosen level with their schedule, and forgets one of another level", () => {
    setup();
    fill("Disciplina", GYM.id);
    fill("Modalidad", "competitive");
    expect(screen.queryByLabelText("Grupo")).toBeNull();
    fill("Nivel", "2");
    expect(
      within(field("Grupo")).getAllByRole("option").map((option) => option.textContent),
    ).toEqual(["Elige el grupo", "Nivel 2 tarde · Martes y jueves · 16:00"]);
    expect(field("Grupo")).toHaveAccessibleDescription(NO_GROUP_HINT);
    fill("Grupo", "5f1d3c2a-6b4e-4c1d-9a7b-2e5f6a7b8c9d");
    expect(field("Grupo")).not.toHaveAccessibleDescription();
    fill("Nivel", "3");
    expect(field("Grupo")).toHaveValue("");
    fill("Nivel", "4");
    expect(field("Grupo")).toHaveAccessibleDescription(NO_GROUPS_HINT);
  });

  it("sends the values and shows the credentials once on success", async () => {
    const action = vi.fn<CreateAthleteAction>(async () => ({
      status: "created",
      username: "sofiaramirez",
    }));
    setup(action);
    fillRequired();
    fireEvent.click(field("Es adulta"));
    fill("Disciplina", GYM.id);
    fill("Modalidad", "competitive");
    fill("Nivel", "2");
    fill("Grupo", "5f1d3c2a-6b4e-4c1d-9a7b-2e5f6a7b8c9d");
    await submit();

    expect(action).toHaveBeenCalledExactlyOnceWith({
      firstName: "Sofía",
      secondName: "",
      firstSurname: "Ramírez",
      secondSurname: "",
      docType: "TI",
      docNumber: "1023456789",
      isAdult: true,
      disciplineId: GYM.id,
      modality: "competitive",
      level: "2",
      groupId: "5f1d3c2a-6b4e-4c1d-9a7b-2e5f6a7b8c9d",
    }, NO_ADDITIONAL_DATA);
    expect(screen.getByRole("heading", { name: "Deportista creada" })).toHaveFocus();
    expect(screen.getByText("sofiaramirez")).toBeInTheDocument();
    expect(screen.getByText("La contraseña es el número de documento.")).toBeInTheDocument();
    expect(screen.queryByText("1023456789")).toBeNull();
    expect(screen.queryByRole("button", { name: /contraseña/i })).toBeNull();
    expect(screen.getByRole("link", { name: "Volver a deportistas" })).toHaveAttribute(
      "href",
      "/admin/deportistas",
    );
  });

  it("starts empty on the next visit, also after creating an athlete", async () => {
    const action: CreateAthleteAction = async () => ({ status: "created", username: "sofiaramirez" });
    // Next hides the screen somebody leaves instead of removing it.
    const screenOf = (mode: "visible" | "hidden") => (
      <Activity mode={mode}>
        <AthleteForm disciplines={[GYM, CHEER]} groups={GROUPS} action={action} />
      </Activity>
    );
    const { rerender } = render(screenOf("visible"));
    fillRequired();
    await submit();
    expect(screen.getByRole("heading", { name: "Deportista creada" })).toBeInTheDocument();
    rerender(screenOf("hidden"));
    rerender(screenOf("visible"));
    expect(screen.queryByText("sofiaramirez")).toBeNull();
    expect(field("Primer nombre")).toHaveValue("");
    expect(field("Número de documento")).toHaveValue("");
  });

  it("copies the username with the 'Usuario copiado' toast", async () => {
    const writeText = vi.fn(async () => {});
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    setup(vi.fn(async () => ({ status: "created" as const, username: "sofiaramirez" })));
    fillRequired();
    await submit();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Copiar usuario" }));
    });
    expect(writeText).toHaveBeenCalledWith("sofiaramirez");
    expect(toast.success).toHaveBeenCalledWith("Usuario copiado");
  });

  it("shows the duplicate document error under the number", async () => {
    setup(vi.fn(async () => ({ status: "duplicate" as const })));
    fillRequired();
    await submit();
    expect(field("Número de documento")).toHaveAccessibleDescription(
      "Ya existe una deportista con este tipo y número de documento.",
    );
  });

  it("shows the server error alert and keeps the values", async () => {
    setup(vi.fn(async () => ({ status: "error" as const })));
    fillRequired();
    await submit();
    expect(screen.getByRole("alert")).toHaveTextContent(SERVER_ERROR);
    expect(field("Primer nombre")).toHaveValue("Sofía");
  });

  it("marks the submit busy while saving", async () => {
    let resolve: (value: { status: "error" }) => void = () => {};
    setup(() => new Promise((r) => (resolve = r)));
    fillRequired();
    await submit();
    expect(screen.getByRole("button", { name: "Crear deportista" })).toHaveAttribute(
      "aria-busy",
      "true",
    );
    await act(async () => resolve({ status: "error" }));
    expect(screen.getByRole("button", { name: "Crear deportista" })).not.toHaveAttribute(
      "aria-busy",
    );
  });
});

describe("'Datos adicionales' (ADR-0036)", () => {
  const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
  const group = (name: string) => within(screen.getByRole("group", { name }));
  const fillIn = (name: string, label: string, value: string) =>
    fireEvent.change(group(name).getByLabelText(label, { exact: true }), { target: { value } });
  const created = () =>
    vi.fn<CreateAthleteAction>(async () => ({ status: "created", username: "sofiaramirez" }));

  it("is closed at first, and says that health is not registered here", () => {
    setup();
    const toggle = screen.getByRole("button", { name: ADDITIONAL_TITLE });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(field("Fecha de nacimiento")).not.toHaveAttribute("aria-required");
    expect(screen.getByText(/Los datos de salud los llenan ella o su acudiente/)).toBeInTheDocument();
    expect(screen.queryByLabelText(/alergias|EPS|acepto/i)).toBeNull();
  });

  it("sends the groups that were added", async () => {
    const action = created();
    setup(action);
    fillRequired();
    press(ADDITIONAL_TITLE);
    fill("Fecha de nacimiento", "2014-03-14");
    fill("Celular de la deportista", "310 555 0101");
    press("Agregar acudiente");
    fillIn("Acudiente", "Primer nombre", "Marta");
    fillIn("Acudiente", "Primer apellido", "Ruiz");
    fillIn("Acudiente", "Parentesco", "Madre");
    fillIn("Acudiente", "Celular", "3105550102");
    await submit();
    expect(action.mock.calls[0][0]).toMatchObject({ firstName: "Sofía", firstSurname: "Ramírez" });
    expect(action.mock.calls[0][1]).toMatchObject({
      birthDate: "2014-03-14",
      phone: "310 555 0101",
      home: null,
      guardian: { firstName: "Marta", firstSurname: "Ruiz", relationship: "Madre", phone: "3105550102" },
      emergency: null,
    });
  });

  it("an added group goes complete: the summary names it and opens the section", async () => {
    const action = created();
    setup(action);
    fillRequired();
    press(ADDITIONAL_TITLE);
    press("Agregar contacto de emergencia");
    press(ADDITIONAL_TITLE);
    expect(screen.queryByRole("group", { name: "Contacto de emergencia" })).toBeNull();
    expect(screen.getByText("Con datos")).toBeInTheDocument();
    await submit();

    expect(action).not.toHaveBeenCalled();
    const line = within(screen.getByRole("alert")).getByRole("link", {
      name: "Contacto de emergencia, Primer nombre: Escribe el primer nombre.",
    });
    const input = group("Contacto de emergencia").getByLabelText("Primer nombre");
    expect(line).toHaveAttribute("href", `#${input.id}`);
    expect(input).toHaveAttribute("aria-invalid", "true");

    press("Quitar contacto de emergencia");
    expect(screen.queryByRole("alert")).toBeNull();
    await submit();
    expect(action).toHaveBeenCalledExactlyOnceWith(expect.anything(), NO_ADDITIONAL_DATA);
  });

  it("shows the errors that only the server finds", async () => {
    setup(async () => ({ status: "invalid", fieldErrors: {}, additionalErrors: { personal: { phone: "Revisa el celular." } } }));
    fillRequired();
    await submit();
    expect(field("Celular de la deportista")).toHaveAccessibleDescription("Revisa el celular.");
  });

  it("each group has its title once", () => {
    setup();
    press(ADDITIONAL_TITLE);
    press("Agregar dirección");
    expect(screen.getAllByText("Dirección", { exact: true })).toHaveLength(1);
  });

  it("an adult has no guardian, and a date that contradicts the mark says so", () => {
    setup();
    press(ADDITIONAL_TITLE);
    fill("Fecha de nacimiento", "1990-01-01");
    expect(field("Fecha de nacimiento")).toHaveAccessibleDescription(minorHint(false));
    fireEvent.click(field("Es adulta"));
    expect(field("Fecha de nacimiento")).toHaveAccessibleDescription("");
    expect(screen.queryByRole("button", { name: "Agregar acudiente" })).toBeNull();
  });
});
