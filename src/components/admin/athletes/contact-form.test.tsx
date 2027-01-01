import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { push } = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, refresh: vi.fn() }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn() } }));

import { READ_ONLY_TAG } from "@/components/forms/words";
import type { AccountResult } from "@/lib/accounts/account-schema";
import { EMPTY_STEP_VALUES } from "@/lib/onboarding/schema";

import {
  CONTACT_NOTE,
  ContactCorrectionForm,
  type CorrectionData,
  EMERGENCY_NOTE,
  FILLING_IN,
  FIRST_GUARDIAN_NOTE,
  FIRST_LOGIN_NOTE,
  GUARDIAN_NOTE,
} from "./contact-form";

const PROFILE = "/admin/deportistas/a1";
const main = { name: "Marta Ruiz", relationship: "Madre", phone: "3105550102" };
const SEEN = { phone: "saved" };

const contact = (hasAddress: boolean): CorrectionData => ({
  section: "contacto",
  values: { ...EMPTY_STEP_VALUES.contacto, hasAddress },
  seen: SEEN,
});
const guardian: CorrectionData = {
  section: "acudiente",
  values: { ...EMPTY_STEP_VALUES.acudiente, phone: main.phone },
  seen: SEEN,
  main,
  isWaiting: false,
};

const fill = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const save = () => act(async () => void fireEvent.click(screen.getByRole("button", { name: "Guardar" })));

function setup(data: CorrectionData, { isComplete = true, result = { status: "saved" } as AccountResult } = {}) {
  const saveAction = vi.fn(async () => result);
  render(<ContactCorrectionForm data={data} isComplete={isComplete} backHref={PROFILE} saveAction={saveAction} />);
  return saveAction;
}

beforeEach(() => vi.clearAllMocks());

describe("ContactCorrectionForm (ADR-0036, L96)", () => {
  it("guardian: the one who accepted the terms is only to read, except the phone", async () => {
    const saveAction = setup(guardian);
    expect(screen.getByLabelText("Nombre")).toHaveValue(main.name);
    expect(screen.getAllByText(READ_ONLY_TAG)).toHaveLength(2);
    expect(screen.getByText(GUARDIAN_NOTE)).toBeInTheDocument();
    fill("Celular", "320 000 0000");
    await save();
    expect(saveAction).toHaveBeenCalledWith(expect.objectContaining({ phone: "320 000 0000" }), SEEN);
    expect(push).toHaveBeenCalledWith(PROFILE);
  });

  it("guardian: before the first login nobody has accepted yet", () => {
    setup(guardian, { isComplete: false });
    expect(screen.getByText(FIRST_GUARDIAN_NOTE)).toBeInTheDocument();
  });

  it("contact: once she finished her first login, the address is always there", async () => {
    const saveAction = setup(contact(true));
    expect(screen.getByText(CONTACT_NOTE)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /dirección/ })).toBeNull();
    await save();
    expect(screen.getByRole("link", { name: /^Barrio/ })).toBeInTheDocument();
    expect(saveAction).not.toHaveBeenCalled();
  });

  it("contact: before it, the phone goes alone or with a whole address", async () => {
    const saveAction = setup(contact(false), { isComplete: false });
    expect(screen.getByText(FIRST_LOGIN_NOTE)).toBeInTheDocument();
    fill("Celular", "300 123 4567");
    fireEvent.click(screen.getByRole("button", { name: "Agregar dirección" }));
    await save();
    expect(screen.getByRole("link", { name: /^Barrio/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Quitar dirección" }));
    await save();
    expect(saveAction).toHaveBeenCalledWith(expect.objectContaining({ phone: "300 123 4567", hasAddress: false }), SEEN);
  });

  it("emergency: says who else sees it, and why it cannot be saved while she fills in her data", async () => {
    const values = {
      ...EMPTY_STEP_VALUES.emergencia,
      emergencyFirstName: "Rosa",
      emergencyFirstSurname: "Díaz",
      emergencyPhone: "3105550104",
    };
    setup({ section: "emergencia", values, seen: SEEN }, { result: { status: "filling-in" } });
    expect(screen.getByText(EMERGENCY_NOTE)).toBeInTheDocument();
    await save();
    expect(screen.getByRole("alert")).toHaveTextContent(FILLING_IN);
    expect(push).not.toHaveBeenCalled();
  });
});
