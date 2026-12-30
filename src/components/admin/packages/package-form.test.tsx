import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ push: vi.fn() }));

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: mocks.push }) }));

import type { PackageDetail } from "@/lib/catalog/packages";
import { PACKAGE_MESSAGES } from "@/lib/catalog/packages-schema";
import type { DisciplineOption } from "@/lib/training/scope";

import {
  EDIT_TITLE,
  NEW_TITLE,
  type SavePackageAction,
  PackageForm,
  SERVER_ERROR,
} from "./package-form";

const DISCIPLINES: DisciplineOption[] = [
  { id: "7f9d9b1e-0000-4000-8000-000000000001", name: "Gimnasia artística", hasLevels: true },
  { id: "7f9d9b1e-0000-4000-8000-000000000002", name: "Porras", hasLevels: false },
];

const PACKAGE: PackageDetail = {
  id: "p1",
  name: "Paquete de 8 clases",
  disciplineId: DISCIPLINES[0].id,
  discipline: "Gimnasia artística",
  hasLevels: true,
  modality: "competitive",
  level: 2,
  classesPerMonth: 8,
  priceCop: 180000,
  active: true,
};

function setup(overrides: { pkg?: PackageDetail | null; action?: SavePackageAction } = {}) {
  const action = overrides.action ?? vi.fn(async () => ({ status: "saved" as const }));
  render(
    <PackageForm pkg={overrides.pkg ?? null} disciplines={DISCIPLINES} action={action} />,
  );
  return { action };
}

const field = (label: string) => screen.getByLabelText(label, { exact: true });

function fillValidPackage() {
  fireEvent.change(field("Nombre del paquete"), { target: { value: "Paquete de 8 clases" } });
  fireEvent.change(field("Disciplina"), { target: { value: DISCIPLINES[0].id } });
  fireEvent.change(field("Modalidad"), { target: { value: "competitive" } });
  fireEvent.change(field("Nivel"), { target: { value: "2" } });
  fireEvent.change(field("Clases por mes"), { target: { value: "8" } });
  fireEvent.change(field("Precio en COP"), { target: { value: "180000" } });
}

beforeEach(() => {
  mocks.push.mockClear();
});

describe("PackageForm (S12, 'Admin · … · paquete editar')", () => {
  it("goes back to the list once the package is saved", async () => {
    const action = vi.fn(async () => ({ status: "saved" as const }));
    setup({ action });

    fillValidPackage();
    fireEvent.click(screen.getByRole("button", { name: "Guardar" }));

    await waitFor(() => expect(mocks.push).toHaveBeenCalledWith("/admin/paquetes"));
  });

  it("resets 'Nuevo paquete' after saving so the next package starts empty and not busy", async () => {
    // Next keeps visited routes alive, so the same form instance is shown again.
    const action = vi.fn(async () => ({ status: "saved" as const }));
    setup({ action });

    fillValidPackage();
    fireEvent.click(screen.getByRole("button", { name: "Guardar" }));

    await waitFor(() => expect(mocks.push).toHaveBeenCalledWith("/admin/paquetes"));
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Guardar" })).not.toHaveAttribute("aria-busy", "true"),
    );
    expect(screen.getByLabelText(/Nombre/)).toHaveValue("");
  });

  it("stays on the form when the server rejects the package", async () => {
    const action = vi.fn(async () => ({ status: "error" as const }));
    setup({ action });

    fillValidPackage();
    fireEvent.click(screen.getByRole("button", { name: "Guardar" }));

    expect(await screen.findByText(SERVER_ERROR)).toBeInTheDocument();
    expect(mocks.push).not.toHaveBeenCalled();
  });

  it("starts empty under 'Nuevo paquete' when there is no package", () => {
    setup();

    expect(screen.getByRole("heading", { name: NEW_TITLE })).toBeInTheDocument();
    expect(field("Nombre del paquete")).toHaveValue("");
    expect(field("Precio en COP")).toHaveValue("");
  });

  it("loads the package being edited into every field", () => {
    setup({ pkg: PACKAGE });

    expect(screen.getByRole("heading", { name: EDIT_TITLE })).toBeInTheDocument();
    expect(field("Nombre del paquete")).toHaveValue("Paquete de 8 clases");
    expect(field("Modalidad")).toHaveValue("competitive");
    expect(field("Nivel")).toHaveValue("2");
    expect(field("Clases por mes")).toHaveValue("8");
    expect(field("Precio en COP")).toHaveValue("180000");
  });

  it("only asks for the level of a competitive package", () => {
    setup({ pkg: PACKAGE });

    expect(field("Nivel")).toBeInTheDocument();
    fireEvent.change(field("Modalidad"), { target: { value: "recreational" } });
    expect(screen.queryByLabelText("Nivel", { exact: true })).not.toBeInTheDocument();
  });

  it("drops the level when the admin leaves competitive, so no stale level is sent", async () => {
    const action: SavePackageAction = vi.fn(async () => ({ status: "saved" as const }));
    setup({ pkg: PACKAGE, action });

    fireEvent.change(field("Modalidad"), { target: { value: "recreational" } });
    fireEvent.click(screen.getByRole("button", { name: "Guardar" }));

    await waitFor(() =>
      expect(action).toHaveBeenCalledWith(
        expect.objectContaining({ modality: "recreational", level: "" }),
      ),
    );
  });

  it("asks neither modality nor level for Porras, and saves it without them (L65)", async () => {
    const action: SavePackageAction = vi.fn(async () => ({ status: "saved" as const }));
    setup({ pkg: PACKAGE, action });

    fireEvent.change(field("Disciplina"), { target: { value: DISCIPLINES[1].id } });
    expect(screen.queryByLabelText("Modalidad", { exact: true })).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Nivel", { exact: true })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Guardar" }));

    await waitFor(() =>
      expect(action).toHaveBeenCalledWith(
        expect.objectContaining({ disciplineId: DISCIPLINES[1].id, modality: "recreational", level: "" }),
      ),
    );
  });

  it("opens a Prenivel package with its level chosen", () => {
    setup({ pkg: { ...PACKAGE, level: 0 } });
    expect(field("Nivel")).toHaveDisplayValue("Prenivel");
  });

  it("shows the designed price error without calling the server", async () => {
    const action = vi.fn(async () => ({ status: "saved" as const }));
    setup({ action });

    fillValidPackage();
    fireEvent.change(field("Precio en COP"), { target: { value: "0" } });
    fireEvent.click(screen.getByRole("button", { name: "Guardar" }));

    expect(await screen.findByText(PACKAGE_MESSAGES.pricePositive)).toBeInTheDocument();
    expect(action).not.toHaveBeenCalled();
  });

  it("links the error summary to every invalid field", async () => {
    setup();

    fireEvent.click(screen.getByRole("button", { name: "Guardar" }));

    const summary = await screen.findByRole("alert");
    expect(summary).toHaveTextContent(`Nombre del paquete: ${PACKAGE_MESSAGES.nameRequired}`);
    expect(summary).toHaveTextContent(`Precio en COP: ${PACKAGE_MESSAGES.priceRequired}`);
  });

  it("clears a field error as soon as the admin edits that field", async () => {
    setup();

    fireEvent.click(screen.getByRole("button", { name: "Guardar" }));
    expect(await screen.findByText(PACKAGE_MESSAGES.nameRequired)).toBeInTheDocument();

    fireEvent.change(field("Nombre del paquete"), { target: { value: "Paquete de 4 clases" } });
    expect(screen.queryByText(PACKAGE_MESSAGES.nameRequired)).not.toBeInTheDocument();
  });

  it("shows the server's duplicate message on the price-free fields it belongs to", async () => {
    const message = "Ya existe un paquete de 8 clases para Nivel 2 en Gimnasia artística.";
    const action = vi.fn(async () => ({ status: "error" as const, message }));
    setup({ action });

    fillValidPackage();
    fireEvent.click(screen.getByRole("button", { name: "Guardar" }));

    expect(await screen.findByText(message)).toBeInTheDocument();
  });

  it("falls back to its own message when the server fails without one", async () => {
    const action = vi.fn(async () => {
      throw new Error("network");
    });
    setup({ action: action as unknown as SavePackageAction });

    fillValidPackage();
    fireEvent.click(screen.getByRole("button", { name: "Guardar" }));

    expect(await screen.findByText(SERVER_ERROR)).toBeInTheDocument();
  });

  it("offers 'Cancelar' back to the list", () => {
    setup();

    expect(screen.getByRole("link", { name: "Cancelar" })).toHaveAttribute(
      "href",
      "/admin/paquetes",
    );
  });
});
