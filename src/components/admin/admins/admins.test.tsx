import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const router = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

import { IDENTITY_MESSAGES, type IdentityFormValues } from "@/lib/accounts/identity-schema";
import type { Admin } from "@/lib/admins/list";
import type { CreateAdminResult } from "@/lib/admins/schema";
import type { InactivateFormValues } from "@/lib/athletes/profile-schema";
import type { ChangeResult } from "@/lib/hours/hours";

import { AdminAccount } from "./admin-account";
import { AdminForm } from "./admin-form";
import { ReactivateAdminForm, RetireAdminForm } from "./admin-leave-forms";
import { AdminList } from "./admin-list";

const lucia: Admin = {
  id: "1",
  name: "Lucía Gómez",
  active: true,
  reason: null,
  // Still March 14 in Bogotá.
  createdAt: "2027-03-15T03:00:00Z",
  initials: "LG",
  photoUrl: null,
  names: { firstName: "Lucía", secondName: "María", firstSurname: "Gómez", secondSurname: "Ruiz" },
  username: "luciagomezr",
  docType: "CC",
  docNumber: "1023456789",
  phone: "3001234567",
};
const andres: Admin = { ...lucia, id: "2", name: "Andrés Peña", initials: "AP" };
const out: Admin = { ...lucia, id: "3", name: "Nora Díaz", initials: "ND", active: false, reason: "Cambio de ciudad" };

const press = (name: string) =>
  act(async () => {
    fireEvent.click(screen.getByRole("button", { name }));
  });

beforeEach(() => vi.clearAllMocks());

describe("AdminList ('Admin · … · cuentas admin', L97)", () => {
  it("shows who is active since when, and apart who left and why", () => {
    render(<AdminList admins={[lucia, andres, out]} ownId="1" />);
    const rows = (name: string) =>
      within(screen.getByRole("region", { name })).getAllByRole("listitem").map((row) => row.textContent);
    expect(rows("Cuentas de admin")).toEqual([
      "LGLucía Gómez (tú)Activa · Creada el 14 de marzo de 2027Mi cuenta",
      "APAndrés PeñaActiva · Creada el 14 de marzo de 2027Ver",
    ]);
    expect(rows("Dadas de baja")).toEqual(["NDNora DíazMotivo: Cambio de ciudadVer"]);
    expect(screen.getByRole("link", { name: "Mi cuenta" })).toHaveAttribute("href", "/admin/mi-cuenta");
    expect(screen.getByRole("link", { name: "Ver a Andrés Peña" })).toHaveAttribute("href", "/admin/configuracion/cuentas/2");
    expect(screen.getByRole("link", { name: "Nueva cuenta de admin" })).toHaveAttribute("href", "/admin/configuracion/cuentas/nueva");
  });

  it("has no list of the ones who left when nobody did", () => {
    render(<AdminList admins={[lucia]} ownId="1" />);
    expect(screen.queryByRole("region", { name: "Dadas de baja" })).toBeNull();
  });
});

describe("AdminAccount", () => {
  const setup = (admin: Admin, lock: React.ComponentProps<typeof AdminAccount>["lock"] = { account: null, network: null }) =>
    render(<AdminAccount admin={admin} lock={lock} unlockAction={async () => ({ status: "saved" })} />);

  it("has the whole name, the data and what can be done", () => {
    setup(lucia);
    expect(screen.getByRole("heading", { name: "Lucía María Gómez Ruiz" })).toBeInTheDocument();
    expect(screen.getByText("Cédula de ciudadanía · 1023456789")).toBeInTheDocument();
    expect(screen.getByText("Sin bloqueos")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Corregir documento de Lucía Gómez" })).toHaveAttribute("href", "/admin/configuracion/cuentas/1/documento");
    expect(screen.getByRole("link", { name: "Dar de baja a Lucía Gómez" })).toHaveAttribute("href", "/admin/configuracion/cuentas/1/baja");
    expect(screen.queryByText(/Eliminar/)).toBeNull();
  });

  it("offers to open it when it is locked", () => {
    setup(lucia, { account: { failures: 5, until: "2027-01-10T21:32:00Z" }, network: null });
    expect(screen.getByRole("button", { name: "Desbloquear la cuenta de Lucía Gómez" })).toBeInTheDocument();
  });

  it("offers to bring back one who left, with the reason and without a lock", () => {
    setup(out, null);
    expect(screen.getByText("Cambio de ciudad")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Reactivar a Nora Díaz" })).toHaveAttribute("href", "/admin/configuracion/cuentas/3/reactivar");
    expect(screen.queryByRole("link", { name: /Dar de baja/ })).toBeNull();
    expect(screen.queryByText("Ingreso")).toBeNull();
  });
});

describe("AdminForm ('cuenta admin alta')", () => {
  const fill = (values: Record<string, string>) => {
    for (const [label, value] of Object.entries(values)) fireEvent.change(screen.getByLabelText(label), { target: { value } });
  };
  function setup(result: CreateAdminResult) {
    const action = vi.fn<(values: IdentityFormValues) => Promise<CreateAdminResult>>(async () => result);
    render(<AdminForm action={action} />);
    return action;
  }

  it("has the name in four fields, without RC, and asks for what is missing", async () => {
    const action = setup({ status: "error" });
    expect(screen.getAllByRole("textbox").map((field) => field.getAttribute("id")?.split("-").pop())).toEqual([
      "firstName",
      "secondName",
      "firstSurname",
      "secondSurname",
      "docNumber",
    ]);
    expect(within(screen.getByLabelText("Tipo de documento")).getAllByRole("option")).toHaveLength(2);
    await press("Crear cuenta");
    expect(screen.getByRole("alert")).toHaveFocus();
    expect(action).not.toHaveBeenCalled();
  });

  it("hands over the username once it is created, never the number", async () => {
    setup({ status: "created", username: "andrespena" });
    fill({ "Primer nombre": "Andrés", "Primer apellido": "Peña", "Número de documento": "1023456780" });
    await press("Crear cuenta");
    expect(screen.getByRole("heading", { name: "Cuenta de admin creada" })).toHaveFocus();
    expect(screen.getByText("andrespena")).toBeInTheDocument();
    expect(screen.queryByText(/1023456780/)).toBeNull();
    expect(screen.getByRole("link", { name: "Volver a las cuentas" })).toHaveAttribute("href", "/admin/configuracion/cuentas");
  });

  it("marks the document that another account has", async () => {
    setup({ status: "duplicate" });
    fill({ "Primer nombre": "Andrés", "Primer apellido": "Peña", "Número de documento": "1023456780" });
    await press("Crear cuenta");
    expect(screen.getByLabelText("Número de documento")).toHaveAccessibleDescription(IDENTITY_MESSAGES.duplicate);
  });
});

describe("RetireAdminForm and ReactivateAdminForm", () => {
  function setup(result: ChangeResult) {
    const action = vi.fn<(values: InactivateFormValues) => Promise<ChangeResult>>(async () => result);
    render(<RetireAdminForm adminId="2" name="Andrés Peña" action={action} />);
    return action;
  }

  it("asks for the reason, sends it and goes back to the list", async () => {
    const action = setup({ status: "saved" });
    expect(screen.getByRole("heading", { name: "¿Dar de baja la cuenta de admin de Andrés Peña?" })).toBeInTheDocument();
    await press("Dar de baja");
    expect(screen.getByRole("alert")).toHaveTextContent("Motivo: Selecciona un motivo.");
    expect(action).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("Motivo"), { target: { value: "other" } });
    fireEvent.change(screen.getByLabelText("¿Cuál es el motivo?"), { target: { value: "Dejó la academia" } });
    await press("Dar de baja");
    expect(action.mock.calls[0][0]).toEqual({ reasonKind: "other", reasonText: "Dejó la academia" });
    expect(router.push).toHaveBeenCalledExactlyOnceWith("/admin/configuracion/cuentas");
  });

  it("stays and explains what the database refused", async () => {
    setup({ status: "error", message: "No puedes darte de baja. Tiene que hacerlo otro admin." });
    fireEvent.change(screen.getByLabelText("Motivo"), { target: { value: "injury" } });
    await press("Dar de baja");
    expect(screen.getByRole("alert")).toHaveTextContent("Tiene que hacerlo otro admin");
    expect(router.push).not.toHaveBeenCalled();
  });

  it("brings her back with the reason in sight", async () => {
    render(<ReactivateAdminForm adminId="3" name="Nora Díaz" reason="Cambio de ciudad" action={async () => ({ status: "saved" })} />);
    expect(screen.getByRole("region", { name: "Estado actual" })).toHaveTextContent("Cambio de ciudad");
    await press("Reactivar");
    expect(router.push).toHaveBeenCalledExactlyOnceWith("/admin/configuracion/cuentas/3");
  });
});
