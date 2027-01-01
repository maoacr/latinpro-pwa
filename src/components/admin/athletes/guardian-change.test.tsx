import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { push, refresh, toast } = vi.hoisted(() => ({
  push: vi.fn(),
  refresh: vi.fn(),
  toast: { success: vi.fn(), info: vi.fn() },
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, refresh }) }));
vi.mock("sonner", () => ({ toast }));

import { CHANGE_MESSAGES, type Guardian, NOBODY_STAYS, type PendingChange, type RequestResult } from "@/lib/guardians/change";
import { MESSAGES, OTHER_GUARDIAN } from "@/lib/onboarding/schema";

import {
  GuardianChangeRequestForm,
  REQUESTED,
  REQUESTED_TEXT,
  SUBMIT,
  WHO_NEXT,
  WHO_STAYS,
  emergencyNote,
  waitsNote,
} from "./guardian-change-form";
import { ALREADY_ACCEPTED, CANCEL, CANCELLED, CANCEL_ERROR, CANCEL_TITLE, PendingGuardianChange } from "./pending-guardian-change";

const PROFILE = "/admin/deportistas/a1";
const marta: Guardian = { id: "g1", name: "Marta Ruiz", relationship: "Madre", phone: "3105550102", isMain: true };
const julio: Guardian = { id: "g2", name: "Julio Ríos", relationship: "Padre", phone: "3105550103", isMain: false };
const SEEN = [{ id: "g1", updated_at: "1" }];

beforeEach(() => vi.clearAllMocks());

const fill = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const choose = (name: RegExp | string) => fireEvent.click(screen.getByRole("radio", { name }));
const submit = () => act(async () => void fireEvent.click(screen.getByRole("button", { name: SUBMIT })));
const group = (name: string) => screen.getByRole("radiogroup", { name });

function setup(guardians: Guardian[], result: RequestResult = { status: "saved" }) {
  const requestAction = vi.fn(async () => result);
  render(
    <GuardianChangeRequestForm
      guardians={guardians}
      emergency={{ name: "Marta Ruiz", phone: marta.phone }}
      seen={SEEN}
      backHref={PROFILE}
      requestAction={requestAction}
    />,
  );
  return requestAction;
}

describe("GuardianChangeRequestForm (L102)", () => {
  it("the second guardian: nobody chosen before, and says what will happen before asking", async () => {
    const requestAction = setup([marta, julio]);
    expect(screen.getByText(waitsNote(marta.name))).toBeInTheDocument();
    for (const option of screen.getAllByRole("radio")) expect(option).not.toBeChecked();
    expect(screen.queryByRole("radiogroup", { name: WHO_STAYS })).toBeNull();
    await submit();
    expect(screen.getByRole("link", { name: new RegExp(CHANGE_MESSAGES.guardianRequired) })).toBeInTheDocument();
    expect(requestAction).not.toHaveBeenCalled();

    choose(/Julio Ríos/);
    expect(within(group(WHO_STAYS)).getAllByRole("radio")).toHaveLength(2);
    expect(screen.queryByLabelText("Primer nombre")).toBeNull();
    choose(/Marta Ruiz/);
    const outcome = screen.getByRole("status");
    expect(outcome).toHaveTextContent("Marta Ruiz queda como segundo acudiente.");
    expect(outcome).not.toHaveTextContent("contacto de emergencia");
    await submit();
    expect(requestAction).toHaveBeenCalledWith(expect.objectContaining({ guardianId: "g2", keepId: "g1" }), SEEN);
    expect(toast.success).toHaveBeenCalledWith(REQUESTED, { description: REQUESTED_TEXT });
    expect(push).toHaveBeenCalledWith(PROFILE);
  });

  it("another person: names in four fields, and warns that who leaves is the emergency contact", async () => {
    const requestAction = setup([marta]);
    expect(screen.queryByRole("radiogroup", { name: WHO_NEXT })).toBeNull();
    choose("Nadie más");
    expect(screen.getByText(emergencyNote("Marta Ruiz"))).toBeInTheDocument();
    await submit();
    expect(screen.getByRole("link", { name: new RegExp(MESSAGES.firstNameRequired) })).toBeInTheDocument();
    expect(requestAction).not.toHaveBeenCalled();
    fill("Primer nombre", "Carlos");
    fill("Primer apellido", "Ramírez");
    fill("Parentesco", "Otro");
    fill("Celular", "310 555 0199");
    await submit();
    expect(requestAction).toHaveBeenCalledWith(
      expect.objectContaining({ guardianId: OTHER_GUARDIAN, keepId: NOBODY_STAYS, firstName: "Carlos", relationship: "Otro" }),
      SEEN,
    );
  });

  it("whoever becomes the main one cannot stay as the second one", () => {
    setup([marta, julio]);
    choose("Otra persona");
    fireEvent.click(within(group(WHO_STAYS)).getByRole("radio", { name: /Julio/ }));
    fireEvent.click(within(group(WHO_NEXT)).getByRole("radio", { name: /Julio/ }));
    const stays = within(group(WHO_STAYS));
    expect(stays.queryByRole("radio", { name: /Julio/ })).toBeNull();
    for (const option of stays.getAllByRole("radio")) expect(option).not.toBeChecked();
  });

  it("the guardians changed meanwhile: nothing is asked, and nothing written is lost", async () => {
    setup([marta], { status: "changed" });
    fill("Primer nombre", "Carlos");
    fill("Primer apellido", "Ramírez");
    fill("Parentesco", "Otro");
    fill("Celular", "3105550199");
    choose(/Marta Ruiz/);
    await submit();
    expect(screen.getByRole("alert")).toHaveTextContent("Los acudientes cambiaron");
    expect(screen.getByLabelText("Primer nombre")).toHaveValue("Carlos");
    expect(push).not.toHaveBeenCalled();
  });
});

describe("PendingGuardianChange (L102)", () => {
  const change: PendingChange = {
    id: "c1",
    next: { name: "Carlos Ramírez", relationship: "Otro", phone: "3105550199" },
    stays: null,
    leaves: [marta],
    requestedAt: "2027-01-03T15:32:00Z",
    requestedBy: "Ada Silva",
  };
  const show = (cancelAction = vi.fn()) => {
    render(<PendingGuardianChange change={change} mainName={marta.name} cancelAction={cancelAction} />);
    return cancelAction;
  };
  const confirm = async () => {
    fireEvent.click(screen.getByRole("button", { name: CANCEL }));
    expect(screen.getByRole("alertdialog", { name: CANCEL_TITLE })).toHaveTextContent("Marta Ruiz sigue como acudiente principal");
    await act(async () => void fireEvent.click(screen.getByRole("button", { name: "Sí, cancelar cambio" })));
  };

  it("says who has to accept, what will happen, and who asked for it", () => {
    const { container } = render(<PendingGuardianChange change={change} mainName={marta.name} cancelAction={vi.fn()} />);
    expect(container).toHaveTextContent("Carlos Ramírez (Otro) será el acudiente principal cuando acepte los términos");
    expect(container).toHaveTextContent("Marta Ruiz deja de ser acudiente.");
    expect(container).toHaveTextContent(/Lo pidió Ada Silva el 3 de enero de 2027/);
  });

  it.each([
    ["cancelled", toast.success, CANCELLED],
    ["accepted", toast.info, ALREADY_ACCEPTED],
  ] as const)("%s: says it and reads the record again", async (status, said, text) => {
    const cancelAction = show(vi.fn(async () => ({ status })));
    await confirm();
    expect(cancelAction).toHaveBeenCalledWith("c1");
    expect(said).toHaveBeenCalledWith(text);
    expect(refresh).toHaveBeenCalled();
  });

  it("a failure keeps the question open", async () => {
    show(vi.fn(async () => ({ status: "error" })));
    await confirm();
    expect(screen.getByRole("alertdialog")).toHaveTextContent(CANCEL_ERROR);
    expect(refresh).not.toHaveBeenCalled();
  });
});
