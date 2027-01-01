import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { alertsSeen, redirectingAction } from "@/lib/actions/test-support";
import { ADDRESS_MESSAGES } from "@/lib/address/address";
import { EMPTY_STEP_VALUES, MESSAGES, type StepValues } from "@/lib/onboarding/schema";

import {
  DATA_CHANGED,
  DATA_SERVER_ERROR,
  DataWizard,
  type DataWizardProps,
  INCOMPLETE_ERROR,
  LOAD_CURRENT,
} from "./data-wizard";
import { RELOAD } from "./fields";
import { CONDITIONS_QUESTION, HEALTH_NOTE } from "./health-fields";

const EMPTY: StepValues = {
  ...EMPTY_STEP_VALUES,
  acudiente: { ...EMPTY_STEP_VALUES.acudiente, relationship: "Madre", firstName: "Marta", firstSurname: "Gómez" },
};

const SEEN = { identidad: { at: 1 }, contacto: null, acudiente: { at: 3 }, emergencia: null, salud: null };
const SAVED = { at: "saved" };
const MARTA = { name: "Marta Gómez", relationship: "Madre", phone: "" };

const NOTHING_DONE = { identidad: false, contacto: false, acudiente: false, emergencia: false, salud: true };
const ALL_DONE = { identidad: true, contacto: true, acudiente: true, emergencia: true, salud: true };

function setup(props: Partial<DataWizardProps> = {}) {
  const saveAction = vi.fn<DataWizardProps["saveAction"]>().mockResolvedValue({ status: "saved", seen: SAVED });
  const completeAction = vi.fn<DataWizardProps["completeAction"]>().mockResolvedValue({ status: "error" });
  render(
    <DataWizard
      isMinor
      profile={{
        firstName: "Sofía",
        secondName: null,
        firstSurname: "Ramírez",
        secondSurname: null,
        docType: "TI",
        docNumber: "1072345678",
      }}
      mainGuardian={MARTA}
      initialValues={EMPTY}
      initialSeen={SEEN}
      initialComplete={NOTHING_DONE}
      initialHealthAnswered={false}
      initialStep="identidad"
      saveAction={saveAction}
      completeAction={completeAction}
      {...props}
    />,
  );
  return { saveAction, completeAction };
}

async function click(name: string) {
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name }));
  });
}

const fill = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

beforeEach(() => vi.clearAllMocks());

describe("DataWizard (S9, 'Primer ingreso · … · datos')", () => {
  it("counts only the data steps: 6 for minors, 5 for adults; no email, no discipline", () => {
    setup();
    expect(screen.getByText("Paso 1 de 6 · Identidad")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1, name: "Tus datos" })).toBeInTheDocument();
    expect(screen.queryByText(/correo/i)).toBeNull();
    expect(screen.queryByText(/disciplina/i)).toBeNull();
    expect(screen.getByLabelText("Primer nombre")).toHaveValue("Sofía");
    expect(screen.getByLabelText("Primer nombre")).toHaveAttribute("readonly");
    expect(screen.getByLabelText("Tipo de documento")).toHaveValue("Tarjeta de identidad");
    expect(screen.getByLabelText("Fecha de nacimiento")).toHaveAttribute("aria-required", "true");
    expect(screen.queryByRole("button", { name: "Atrás" })).toBeNull();
  });

  it("adult athletes have no guardian step", () => {
    setup({ isMinor: false });
    expect(screen.getByText("Paso 1 de 5 · Identidad")).toBeInTheDocument();
  });

  it("requires the date of birth inline and in the summary, without saving", async () => {
    const { saveAction } = setup();
    await click("Continuar");
    const summary = screen.getByRole("alert");
    expect(within(summary).getByRole("link", { name: `Fecha de nacimiento: ${MESSAGES.birthDateRequired}` })).toHaveAttribute(
      "href",
      expect.stringMatching(/#.*birthDate$/),
    );
    expect(screen.getByLabelText("Fecha de nacimiento")).toHaveAccessibleDescription(MESSAGES.birthDateRequired);
    expect(saveAction).not.toHaveBeenCalled();
  });

  it("the summary takes the focus when she sends the form, not while she corrects it (L104)", async () => {
    setup({ initialStep: "emergencia" });
    await click("Siguiente");
    expect(screen.getByRole("alert")).toHaveFocus();
    const name = screen.getByLabelText("Primer nombre");
    name.focus();
    fill("Primer nombre", "R");
    expect(name).toHaveFocus();
    await click("Siguiente");
    expect(screen.getByRole("alert")).toHaveFocus();
  });

  it("saves each step and moves on; contact requires address, neighborhood and city", async () => {
    const { saveAction } = setup();
    fill("Fecha de nacimiento", "2014-03-14");
    await click("Continuar");
    expect(saveAction).toHaveBeenCalledWith("identidad", { secondName: "", secondSurname: "", birthDate: "2014-03-14" }, SEEN.identidad);
    expect(screen.getByText("Paso 2 de 6 · Contacto")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1, name: "Cómo contactarte" })).toHaveFocus();

    await click("Continuar");
    for (const message of [
      ADDRESS_MESSAGES.roadTypeRequired,
      ADDRESS_MESSAGES.roadNumberRequired,
      ADDRESS_MESSAGES.crossNumberRequired,
      ADDRESS_MESSAGES.plateRequired,
      ADDRESS_MESSAGES.placeTypeRequired,
      MESSAGES.neighborhoodRequired,
      MESSAGES.cityRequired,
    ]) {
      expect(screen.getAllByText(message, { exact: false }).length).toBeGreaterThan(0);
    }
    expect(screen.getByLabelText("Celular")).not.toHaveAttribute("aria-invalid");
    expect(saveAction).toHaveBeenCalledTimes(1);
  });

  it("contact: the address by parts reads back as one line and saves every part", async () => {
    const { saveAction } = setup({ initialStep: "contacto" });
    fill("Tipo de vía", "carrera");
    fill("Número de la vía", "7");
    fill("Letra de la vía", "a bis");
    fill("Número después del #", "12");
    fill("Letra después del #", "b");
    fill("Placa (número después del guion)", "30");
    expect(screen.queryByLabelText("Nombre del conjunto")).toBeNull();
    fill("Tipo de vivienda", "complex");
    fill("Nombre del conjunto", "Altos del Bosque");
    fill("Torre o bloque", "3");
    fill("Casa o apartamento", "Apto 502");
    expect(screen.getByText("Carrera 7A Bis # 12B - 30, Conjunto Altos del Bosque, Torre 3, Apto 502")).toBeInTheDocument();
    fill("Barrio", "Centro");
    fill("Ciudad", "Fusagasugá");
    await click("Continuar");
    expect(saveAction).toHaveBeenCalledWith(
      "contacto",
      expect.objectContaining({ roadType: "carrera", roadNumber: "7", plate: "30", placeName: "Altos del Bosque" }),
      null,
    );
    expect(screen.getByText("Paso 3 de 6 · Acudiente")).toBeInTheDocument();
  });

  it("contact: an address without nomenclature is written whole", async () => {
    setup({ initialStep: "contacto" });
    fill("Tipo de vía", "other");
    expect(screen.queryByLabelText("Número de la vía")).toBeNull();
    expect(screen.queryByLabelText("Tipo de vivienda")).toBeNull();
    await click("Continuar");
    expect(screen.getByRole("textbox", { name: "Dirección" })).toHaveAccessibleDescription(ADDRESS_MESSAGES.otherRequired);
  });

  it("shows the server error alert when a step cannot be saved", async () => {
    const { saveAction } = setup();
    saveAction.mockResolvedValueOnce({ status: "error" });
    fill("Fecha de nacimiento", "2014-03-14");
    await click("Continuar");
    expect(screen.getByRole("alert")).toHaveTextContent(DATA_SERVER_ERROR);
    // The installed app has no other way to load the page again.
    expect(screen.getByRole("button", { name: RELOAD })).toBeInTheDocument();
    expect(screen.getByText("Paso 1 de 6 · Identidad")).toBeInTheDocument();
  });

  it("guardian step: who accepted is only to read, phone required, optional second guardian", async () => {
    setup({ initialStep: "acudiente" });
    expect(screen.getByText("Paso 3 de 6 · Acudiente")).toBeInTheDocument();
    expect(screen.getByLabelText("Nombre")).toHaveValue("Marta Gómez");
    expect(screen.getByLabelText("Nombre")).toHaveAttribute("readonly");
    expect(screen.getByLabelText("Parentesco")).toHaveValue("Madre");
    expect(screen.queryByLabelText("Primer nombre")).toBeNull();
    await click("Siguiente");
    expect(screen.getAllByText(MESSAGES.guardianPhoneRequired, { exact: false }).length).toBeGreaterThan(0);
    await click("Agregar segundo acudiente");
    const second = within(screen.getByRole("group", { name: "Segundo acudiente" }));
    for (const label of ["Primer nombre", "Segundo nombre", "Primer apellido", "Segundo apellido", "Celular"]) {
      expect(second.getByLabelText(label)).toHaveValue("");
    }
  });

  it("guardian step: without anybody who accepted for her, the whole guardian is asked", async () => {
    const { saveAction } = setup({
      initialStep: "acudiente",
      mainGuardian: null,
      initialValues: { ...EMPTY, acudiente: EMPTY_STEP_VALUES.acudiente },
    });
    fill("Celular", "3101234567");
    await click("Siguiente");
    expect(screen.getByLabelText("Primer nombre")).toHaveAccessibleDescription(MESSAGES.firstNameRequired);
    expect(saveAction).not.toHaveBeenCalled();
  });

  it("sends each step with how it was, and compares the next time with what was saved", async () => {
    const { saveAction } = setup({ initialStep: "acudiente" });
    fill("Celular", "3101234567");
    await click("Siguiente");
    expect(saveAction).toHaveBeenLastCalledWith("acudiente", expect.anything(), SEEN.acudiente);
    await click("Atrás");
    await click("Siguiente");
    expect(saveAction).toHaveBeenLastCalledWith("acudiente", expect.anything(), SAVED);
  });

  it("saved from another screen meanwhile: says so, stays, and offers the current data", async () => {
    const { saveAction } = setup({ initialStep: "acudiente" });
    saveAction.mockResolvedValueOnce({ status: "changed" });
    fill("Celular", "3101234567");
    await click("Siguiente");
    expect(screen.getByRole("alert")).toHaveTextContent(DATA_CHANGED);
    expect(screen.getByRole("button", { name: LOAD_CURRENT })).toBeInTheDocument();
    expect(screen.getByText("Paso 3 de 6 · Acudiente")).toBeInTheDocument();
  });

  it("health step: every field optional with the sensitive-data note", () => {
    setup({ initialStep: "salud" });
    expect(screen.getByRole("heading", { level: 1, name: "Salud (opcional)" })).toBeInTheDocument();
    expect(screen.getByText(HEALTH_NOTE)).toBeInTheDocument();
    for (const label of ["EPS", "Tipo de sangre", "Alergias", "Medicamentos"]) {
      expect(screen.getByLabelText(label)).not.toHaveAttribute("aria-required");
    }
    for (const control of screen.getAllByRole("switch")) expect(control).not.toBeChecked();
  });

  it("health step: goes on without touching it, and the summary says when something was reported", async () => {
    const { saveAction } = setup({ initialStep: "salud", initialComplete: ALL_DONE });
    await click("Siguiente");
    expect(saveAction).toHaveBeenCalledWith("salud", EMPTY_STEP_VALUES.salud, null);
    expect(screen.getByText("Opcional · sin completar")).toBeInTheDocument();
    await click("Editar Salud (opcional)");
    fireEvent.click(screen.getByRole("switch", { name: CONDITIONS_QUESTION }));
    fill("¿Cuál o cuáles?", "Asma");
    await click("Siguiente");
    expect(screen.queryByText("Opcional · sin completar")).toBeNull();
  });

  it("summary: pending sections block the confirmation; complete data calls the action", async () => {
    const { completeAction } = setup({ initialStep: "resumen" });
    expect(screen.getByText("Paso 6 de 6 · Resumen")).toBeInTheDocument();
    expect(screen.getAllByText("Pendiente")).toHaveLength(4);
    expect(screen.getByText("Opcional · sin completar")).toBeInTheDocument();
    await click("Confirmar datos");
    expect(screen.getByRole("alert")).toHaveTextContent(INCOMPLETE_ERROR);
    expect(completeAction).not.toHaveBeenCalled();

    await click("Editar Contacto");
    expect(screen.getByText("Paso 2 de 6 · Contacto")).toBeInTheDocument();
  });

  it("summary: confirms when every required section is saved", async () => {
    const { completeAction } = setup({ initialStep: "resumen", initialComplete: ALL_DONE });
    await click("Confirmar datos");
    expect(completeAction).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("alert")).toHaveTextContent(DATA_SERVER_ERROR);
  });

  it("confirmed: no alert, and busy until the next screen opens", async () => {
    setup({ initialStep: "resumen", initialComplete: ALL_DONE, completeAction: redirectingAction });
    const seen = alertsSeen();
    await click("Confirmar datos");
    expect(seen()).toEqual([]);
    expect(screen.getByRole("button", { name: "Confirmar datos" })).toBeDisabled();
  });

  it("without connection: the alert shows and she can try again", async () => {
    const completeAction = vi.fn().mockRejectedValue(new TypeError("Failed to fetch"));
    setup({ initialStep: "resumen", initialComplete: ALL_DONE, completeAction });
    await click("Confirmar datos");
    expect(screen.getByRole("alert")).toHaveTextContent(DATA_SERVER_ERROR);
    expect(screen.getByRole("button", { name: "Confirmar datos" })).toBeEnabled();
  });
});
