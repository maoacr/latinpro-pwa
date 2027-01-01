import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { alertsSeen, redirectingAction } from "@/lib/actions/test-support";
import { MESSAGES } from "@/lib/onboarding/schema";
import { nameValues } from "@/lib/people/full-name";

import { DECLARATION_LABEL, SENSITIVE_NOTE } from "./acceptance-sheet";
import { CORRECT, MAIN_HINT, SOMEBODY_ELSE, WHO_ACCEPTS, WHO_STAYS, staysNote } from "./consent-guardian";
import {
  CONSENT_CHANGED,
  CONSENT_SERVER_ERROR,
  LOAD_CURRENT,
  TermsForm,
  type TermsFormProps,
} from "./terms-form";

// The Radix checkbox measures itself; jsdom has no ResizeObserver.
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

const DOCUMENTS: TermsFormProps["documents"] = [
  { kind: "terms", version: 1, title: "Términos y condiciones", body: "Texto pendiente de revisión legal." },
  {
    kind: "data_policy",
    version: 1,
    title: "Política de tratamiento de datos personales",
    body: "Texto pendiente de revisión legal.",
  },
];

const NOBODY: TermsFormProps["guardian"] = { guardians: [], lastGuardian: null, becomesMain: true };
const SEEN: TermsFormProps["seen"] = { isMinor: true, documents: [], guardians: [] };

function setup(props: Partial<TermsFormProps> = {}) {
  const action = vi.fn<TermsFormProps["action"]>().mockResolvedValue({ status: "error" });
  render(
    <TermsForm
      isMinor={false}
      variant="first"
      documents={DOCUMENTS}
      guardian={NOBODY}
      seen={SEEN}
      action={action}
      {...props}
    />,
  );
  return action;
}

async function submit() {
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Aceptar y continuar" }));
  });
}

const check = (name: string) => fireEvent.click(screen.getByRole("checkbox", { name }));

beforeEach(() => vi.clearAllMocks());

describe("TermsForm (S9, 'Primer ingreso · … · terminos')", () => {
  it("adult: two separate acceptances, no guardian fields and no email", () => {
    setup();
    expect(screen.getByRole("heading", { level: 1, name: "Términos y condiciones" })).toBeInTheDocument();
    expect(screen.getByText("Revisa y acepta los términos y la política de datos para continuar.")).toBeInTheDocument();
    expect(screen.getAllByRole("checkbox")).toHaveLength(2);
    expect(screen.getByRole("checkbox", { name: "Acepto los términos y condiciones" })).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "Acepto la política de tratamiento de datos" })).toHaveAccessibleDescription(
      SENSITIVE_NOTE,
    );
    expect(screen.queryByLabelText(/acudiente/i)).toBeNull();
    expect(screen.queryByText(/correo/i)).toBeNull();
  });

  it("adult: shows both missing acceptances inline and in the summary without calling the action", async () => {
    const action = setup();
    await submit();
    const summary = screen.getByRole("alert");
    expect(within(summary).getByText("Revisa los campos marcados:")).toBeInTheDocument();
    expect(within(summary).getByRole("link", { name: `Términos y condiciones: ${MESSAGES.termsRequired}` })).toBeInTheDocument();
    expect(
      within(summary).getByRole("link", { name: `Política de tratamiento de datos: ${MESSAGES.dataPolicyRequired}` }),
    ).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "Acepto los términos y condiciones" })).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    expect(action).not.toHaveBeenCalled();
  });

  it("minor: collects the guardian data and the legal-representative declaration with the acceptance", async () => {
    const action = setup({ isMinor: true });
    expect(
      screen.getByText("Como la deportista es menor de edad, los términos los acepta su acudiente."),
    ).toBeInTheDocument();
    for (const label of ["Primer nombre", "Segundo nombre", "Primer apellido", "Segundo apellido", "Tipo de documento", "Número de documento", "Parentesco"]) {
      expect(screen.getByLabelText(label)).toBeInTheDocument();
    }
    await submit();
    expect(action).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Primer nombre")).toHaveAccessibleDescription(MESSAGES.firstNameRequired);
    expect(screen.getByLabelText("Primer apellido")).toHaveAccessibleDescription(MESSAGES.firstSurnameRequired);
    expect(screen.getByLabelText("Segundo nombre")).not.toHaveAttribute("aria-invalid");
    expect(
      screen.getByRole("link", { name: `Primer nombre del acudiente: ${MESSAGES.firstNameRequired}` }),
    ).toBeInTheDocument();
    expect(screen.getByText(MESSAGES.declarationRequired)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Primer nombre"), { target: { value: "Marta" } });
    fireEvent.change(screen.getByLabelText("Primer apellido"), { target: { value: "Gómez" } });
    fireEvent.change(screen.getByLabelText("Número de documento"), { target: { value: "52123456" } });
    fireEvent.change(screen.getByLabelText("Parentesco"), { target: { value: "Madre" } });
    check("Acepto los términos como acudiente responsable");
    check("Autorizo el tratamiento de los datos de la deportista");
    check(DECLARATION_LABEL);
    await submit();
    const sent = {
      termsAccepted: true,
      dataPolicyAccepted: true,
      guardianId: "other",
      keepGuardianId: "",
      guardianFirstName: "Marta",
      guardianSecondName: "",
      guardianFirstSurname: "Gómez",
      guardianSecondSurname: "",
      guardianDocType: "CC",
      guardianDocNumber: "52123456",
      guardianRelationship: "Madre",
      declarationAccepted: true,
    };
    expect(action).toHaveBeenCalledWith(sent, SEEN);
    expect(screen.getByRole("alert")).toHaveTextContent(CONSENT_SERVER_ERROR);
  });

  it("correcting a field keeps her in it: only sending the form goes to the summary", async () => {
    setup({ isMinor: true });
    await submit();
    const summary = document.activeElement;
    expect(summary).toHaveTextContent("Primer nombre del acudiente");
    const name = screen.getByLabelText("Primer nombre");
    act(() => name.focus());
    fireEvent.change(name, { target: { value: "M" } });
    expect(name).toHaveFocus();
    await submit();
    expect(summary).toHaveFocus();
  });

  it("new version: the changes title and two checkboxes with the versions", () => {
    setup({
      variant: "new-version",
      documents: [{ ...DOCUMENTS[0], version: 2 }, DOCUMENTS[1]],
    });
    expect(screen.getByRole("heading", { level: 1, name: "Hay cambios en los términos" })).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "Acepto la versión 2 de los términos y condiciones" })).toBeInTheDocument();
    expect(
      screen.getByRole("checkbox", { name: "Acepto la versión 1 de la política de tratamiento de datos" }),
    ).toBeInTheDocument();
  });

  it.each([
    // Three words have two readings, so the guardian writes them again.
    ["Ana Ruiz Gómez", ["", "", "", ""]],
    ["Marta Gómez", ["Marta", "", "Gómez", ""]],
  ])("new version: %j, saved in one field, is asked in four", (savedName, expected) => {
    const none = { firstName: null, secondName: null, firstSurname: null, secondSurname: null };
    setup({
      isMinor: true,
      variant: "new-version",
      guardian: {
        ...NOBODY,
        lastGuardian: { name: nameValues(none, savedName), docType: "CC", docNumber: "123456", relationship: "Madre" },
      },
    });
    expect(screen.getAllByRole("textbox", { name: /nombre|apellido/i })).toHaveLength(4);
    const shown = ["Primer nombre", "Segundo nombre", "Primer apellido", "Segundo apellido"].map(
      (name) => screen.getByRole<HTMLInputElement>("textbox", { name }).value,
    );
    expect(shown).toEqual(expected);
  });

  it("accepted: no alert, and busy until the next step opens", async () => {
    setup({ action: redirectingAction });
    const seen = alertsSeen();
    check("Acepto los términos y condiciones");
    check("Acepto la política de tratamiento de datos");
    await submit();
    expect(seen()).toEqual([]);
    expect(screen.getByRole("button", { name: "Aceptar y continuar" })).toBeDisabled();
  });

  it("without connection: the alert shows and she can try again", async () => {
    setup({ action: vi.fn().mockRejectedValue(new TypeError("Failed to fetch")) });
    check("Acepto los términos y condiciones");
    check("Acepto la política de tratamiento de datos");
    await submit();
    expect(screen.getByRole("alert")).toHaveTextContent(CONSENT_SERVER_ERROR);
    expect(screen.getByRole("button", { name: "Aceptar y continuar" })).toBeEnabled();
  });

  it("shows the full text of both documents in a sheet", async () => {
    setup();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Leer el texto completo" }));
    });
    const dialog = screen.getByRole("dialog", { name: "Texto completo" });
    expect(within(dialog).getByRole("heading", { name: "Política de tratamiento de datos personales" })).toBeInTheDocument();
    expect(within(dialog).getAllByText("Texto pendiente de revisión legal.")).toHaveLength(2);
    expect(within(dialog).getByRole("button", { name: "Entendido" })).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Volver" })).toBeInTheDocument();
  });
});

describe("TermsForm with the guardians the academy registered (L101)", () => {
  const person = (id: string, firstName: string, firstSurname: string, relationship: string) => ({
    id,
    fullName: `${firstName} ${firstSurname}`,
    name: { firstName, secondName: "", firstSurname, secondSurname: "" },
    docType: "" as const,
    docNumber: "",
    relationship,
    phone: "3105550102",
  });
  const MARTA = person("11111111-1111-4111-8111-111111111111", "Marta", "Gómez", "Madre");
  const JULIO = person("22222222-2222-4222-8222-222222222222", "Julio", "Ramírez", "Padre");
  const two: TermsFormProps["guardian"] = { ...NOBODY, guardians: [MARTA, JULIO] };

  const choose = (group: string, name: RegExp | string) =>
    fireEvent.click(within(screen.getByRole("radiogroup", { name: group })).getByRole("radio", { name }));
  const write = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
  const accept = () => {
    check("Acepto los términos como acudiente responsable");
    check("Autorizo el tratamiento de los datos de la deportista");
    check(DECLARATION_LABEL);
  };

  it("asks who accepts, with nobody chosen and nothing to write yet", async () => {
    const action = setup({ isMinor: true, guardian: two });
    const group = screen.getByRole("radiogroup", { name: WHO_ACCEPTS });
    expect(within(group).getAllByRole("radio").map((radio) => (radio as HTMLInputElement).checked)).toEqual([false, false, false]);
    expect(group).toHaveAccessibleDescription(MAIN_HINT);
    expect(screen.queryByLabelText("Número de documento")).toBeNull();
    await submit();
    expect(screen.getByRole("link", { name: `${WHO_ACCEPTS} ${MESSAGES.guardianRequired}` })).toBeInTheDocument();
    expect(action).not.toHaveBeenCalled();
  });

  it("a registered guardian only writes her document", async () => {
    const action = setup({ isMinor: true, guardian: two });
    choose(WHO_ACCEPTS, /Julio/);
    expect(screen.queryByLabelText("Primer nombre")).toBeNull();
    expect(screen.queryByLabelText("Parentesco")).toBeNull();
    write("Número de documento", "80123456");
    accept();
    await submit();
    expect(action).toHaveBeenCalledWith(
      expect.objectContaining({
        guardianId: JULIO.id,
        keepGuardianId: "",
        guardianFirstName: "Julio",
        guardianFirstSurname: "Ramírez",
        guardianRelationship: "Padre",
        guardianDocNumber: "80123456",
      }),
      SEEN,
    );
  });

  it("her name can be corrected, and she is still the same person", async () => {
    const action = setup({ isMinor: true, guardian: two });
    choose(WHO_ACCEPTS, /Marta/);
    fireEvent.click(screen.getByRole("button", { name: CORRECT }));
    expect(screen.getByLabelText("Primer nombre")).toHaveValue("Marta");
    write("Segundo nombre", "Lucía");
    write("Número de documento", "52123456");
    accept();
    await submit();
    expect(action).toHaveBeenCalledWith(
      expect.objectContaining({ guardianId: MARTA.id, guardianSecondName: "Lucía" }),
      SEEN,
    );
  });

  it("choosing another person clears what the one before had ticked", () => {
    setup({ isMinor: true, guardian: two });
    choose(WHO_ACCEPTS, /Marta/);
    write("Número de documento", "52123456");
    accept();
    choose(WHO_ACCEPTS, /Julio/);
    for (const box of screen.getAllByRole("checkbox")) expect(box).not.toBeChecked();
    expect(screen.getByLabelText("Número de documento")).toHaveValue("");
  });

  it("somebody else with two registered: says which of the two stays", async () => {
    const action = setup({ isMinor: true, guardian: two });
    choose(WHO_ACCEPTS, SOMEBODY_ELSE);
    write("Primer nombre", "Elena");
    write("Primer apellido", "Peña");
    write("Número de documento", "41123456");
    write("Parentesco", "Otro");
    accept();
    await submit();
    expect(screen.getByRole("link", { name: `${WHO_STAYS} ${MESSAGES.keepGuardianRequired}` })).toBeInTheDocument();
    expect(action).not.toHaveBeenCalled();
    choose(WHO_STAYS, /Marta/);
    await submit();
    expect(action).toHaveBeenCalledWith(
      expect.objectContaining({ guardianId: "other", keepGuardianId: MARTA.id, guardianFirstName: "Elena" }),
      SEEN,
    );
  });

  it("somebody else with one registered: that one stays, and it says so", () => {
    setup({ isMinor: true, guardian: { ...NOBODY, guardians: [MARTA] } });
    choose(WHO_ACCEPTS, SOMEBODY_ELSE);
    expect(screen.getByText(staysNote("Marta Gómez"))).toBeInTheDocument();
    expect(screen.queryByRole("radiogroup", { name: WHO_STAYS })).toBeNull();
  });

  it("a new version after the first login moves no guardian, so it asks nothing about them", () => {
    setup({ isMinor: true, variant: "new-version", guardian: { ...two, becomesMain: false } });
    choose(WHO_ACCEPTS, SOMEBODY_ELSE);
    expect(screen.queryByRole("radiogroup", { name: WHO_STAYS })).toBeNull();
    expect(screen.queryByText(MAIN_HINT)).toBeNull();
  });

  it("the academy changed something meanwhile: nothing is accepted and it offers the current data", async () => {
    setup({ isMinor: true, guardian: two, action: vi.fn().mockResolvedValue({ status: "changed" }) });
    choose(WHO_ACCEPTS, /Marta/);
    write("Número de documento", "52123456");
    accept();
    await submit();
    expect(screen.getByRole("alert")).toHaveTextContent(CONSENT_CHANGED);
    expect(screen.getByRole("button", { name: LOAD_CURRENT })).toBeInTheDocument();
  });
});
