import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { MESSAGES, type StepValues } from "@/lib/onboarding/schema";

import { DATA_SERVER_ERROR, DataWizard, type DataWizardProps, HEALTH_NOTE, INCOMPLETE_ERROR } from "./data-wizard";

const EMPTY: StepValues = {
  identidad: { secondName: "", secondSurname: "", birthDate: "" },
  contacto: { phone: "", address: "", neighborhood: "", city: "" },
  acudiente: {
    relationship: "Madre",
    fullName: "Marta Gómez",
    phone: "",
    hasSecond: false,
    secondRelationship: "",
    secondFullName: "",
    secondPhone: "",
  },
  emergencia: { emergencyName: "", emergencyPhone: "" },
  salud: { eps: "", bloodType: "", allergies: "", conditions: "", medications: "" },
};

const NOTHING_DONE = { identidad: false, contacto: false, acudiente: false, emergencia: false, salud: true };

function setup(props: Partial<DataWizardProps> = {}) {
  const saveAction = vi.fn<DataWizardProps["saveAction"]>().mockResolvedValue({ status: "saved" });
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
      initialValues={EMPTY}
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

  it("saves each step and moves on; contact requires address, neighborhood and city", async () => {
    const { saveAction } = setup();
    fill("Fecha de nacimiento", "2014-03-14");
    await click("Continuar");
    expect(saveAction).toHaveBeenCalledWith("identidad", { secondName: "", secondSurname: "", birthDate: "2014-03-14" });
    expect(screen.getByText("Paso 2 de 6 · Contacto")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1, name: "Cómo contactarte" })).toHaveFocus();

    await click("Continuar");
    for (const message of [MESSAGES.addressRequired, MESSAGES.neighborhoodRequired, MESSAGES.cityRequired]) {
      expect(screen.getAllByText(message, { exact: false }).length).toBeGreaterThan(0);
    }
    expect(screen.getByLabelText("Celular")).not.toHaveAttribute("aria-invalid");
    expect(saveAction).toHaveBeenCalledTimes(1);
  });

  it("shows the server error alert when a step cannot be saved", async () => {
    const { saveAction } = setup();
    saveAction.mockResolvedValueOnce({ status: "error" });
    fill("Fecha de nacimiento", "2014-03-14");
    await click("Continuar");
    expect(screen.getByRole("alert")).toHaveTextContent(DATA_SERVER_ERROR);
    expect(screen.getByText("Paso 1 de 6 · Identidad")).toBeInTheDocument();
  });

  it("guardian step: prefilled from the consent, phone required, optional second guardian", async () => {
    setup({ initialStep: "acudiente" });
    expect(screen.getByText("Paso 3 de 6 · Acudiente")).toBeInTheDocument();
    expect(screen.getByLabelText("Nombre completo del acudiente")).toHaveValue("Marta Gómez");
    await click("Siguiente");
    expect(screen.getAllByText(MESSAGES.guardianPhoneRequired, { exact: false }).length).toBeGreaterThan(0);
    await click("Agregar segundo acudiente");
    expect(screen.getByLabelText("Nombre completo del segundo acudiente")).toBeInTheDocument();
  });

  it("health step: every field optional with the sensitive-data note", () => {
    setup({ initialStep: "salud" });
    expect(screen.getByRole("heading", { level: 1, name: "Salud (opcional)" })).toBeInTheDocument();
    expect(screen.getByText(HEALTH_NOTE)).toBeInTheDocument();
    for (const label of ["EPS", "Tipo de sangre", "Alergias", "Condiciones o lesiones", "Medicamentos"]) {
      expect(screen.getByLabelText(label)).not.toHaveAttribute("aria-required");
    }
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
    const { completeAction } = setup({
      initialStep: "resumen",
      initialComplete: { identidad: true, contacto: true, acudiente: true, emergencia: true, salud: true },
    });
    await click("Confirmar datos");
    expect(completeAction).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("alert")).toHaveTextContent(DATA_SERVER_ERROR);
  });
});
