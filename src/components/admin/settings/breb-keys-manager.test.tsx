import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { BREB_KEY_MESSAGES } from "@/lib/catalog/breb-keys";

import { BrebKeysManager, type BrebKeysManagerProps, KEY_MISSING } from "./breb-keys-manager";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const KEYS = [
  { id: "11111111-1111-4111-8111-111111111111", label: "Principal", key: "@3232940600", accountHolder: "Club Latin Pro", active: true },
  { id: "22222222-2222-4222-8222-222222222222", label: null, key: "@otra", accountHolder: null, active: true },
];

function setup(props: Partial<BrebKeysManagerProps> = {}) {
  const saveAction = vi.fn<BrebKeysManagerProps["saveAction"]>().mockResolvedValue({ status: "saved" });
  const deleteAction = vi.fn<BrebKeysManagerProps["deleteAction"]>().mockResolvedValue({ status: "saved" });
  render(<BrebKeysManager keys={KEYS} saveAction={saveAction} deleteAction={deleteAction} {...props} />);
  return { saveAction, deleteAction };
}

const click = (name: string) => act(async () => fireEvent.click(screen.getByRole("button", { name })));

describe("BrebKeysManager (Configuración › llaves Bre-B)", () => {
  it("lists every key with its label and account holder", () => {
    setup();
    const list = screen.getByRole("list", { name: "Llaves Bre-B" });
    expect(list).toHaveTextContent("Principal");
    expect(list).toHaveTextContent("@3232940600");
    expect(list).toHaveTextContent("Club Latin Pro");
    expect(list).toHaveTextContent("@otra");
  });

  it("adds a key, requiring the key itself", async () => {
    const { saveAction } = setup();
    await click("Agregar otra llave");
    await click("Guardar llave");
    expect(screen.getByText(BREB_KEY_MESSAGES.keyRequired)).toBeInTheDocument();
    expect(saveAction).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText(/^Llave Bre-B/), { target: { value: "@nueva" } });
    fireEvent.change(screen.getByLabelText(/^Titular/), { target: { value: "Academia" } });
    await click("Guardar llave");
    expect(saveAction).toHaveBeenCalledWith(null, { label: "", key: "@nueva", accountHolder: "Academia" });
  });

  it("edits a key with its current values", async () => {
    const { saveAction } = setup();
    await click("Editar @3232940600");
    expect(screen.getByLabelText(/^Llave Bre-B/)).toHaveValue("@3232940600");
    fireEvent.change(screen.getByLabelText(/^Titular/), { target: { value: "Latin Pro SAS" } });
    await click("Guardar llave");
    expect(saveAction).toHaveBeenCalledWith(KEYS[0].id, {
      label: "Principal",
      key: "@3232940600",
      accountHolder: "Latin Pro SAS",
    });
  });

  it("shows the duplicate error of the server", async () => {
    setup({ saveAction: vi.fn<BrebKeysManagerProps["saveAction"]>().mockResolvedValue({ status: "duplicate" }) });
    await click("Agregar otra llave");
    fireEvent.change(screen.getByLabelText(/^Llave Bre-B/), { target: { value: "@otra" } });
    await click("Guardar llave");
    expect(screen.getByText(BREB_KEY_MESSAGES.duplicate)).toBeInTheDocument();
  });

  it("says when the edited key no longer exists", async () => {
    setup({ saveAction: vi.fn<BrebKeysManagerProps["saveAction"]>().mockResolvedValue({ status: "missing" }) });
    await click("Editar @otra");
    await click("Guardar llave");
    expect(screen.getByRole("alert")).toHaveTextContent(KEY_MISSING);
  });

  it("keeps adding a key apart from the card of each key", async () => {
    setup();
    const list = screen.getByRole("list", { name: "Llaves Bre-B" });
    expect(list).not.toContainElement(screen.getByRole("button", { name: "Agregar otra llave" }));
    await click("Agregar otra llave");
    expect(list).not.toContainElement(screen.getByRole("form", { name: "Nueva llave" }));
    expect(screen.getByLabelText(/^Etiqueta/)).toHaveFocus();
    await click("Cancelar");
    expect(screen.getByRole("button", { name: "Agregar otra llave" })).toHaveFocus();
  });

  it("edits inside the card of that key, one form at a time", async () => {
    setup();
    await click("Agregar otra llave");
    await click("Editar @otra");
    expect(screen.getAllByRole("form")).toHaveLength(1);
    const [first, second] = screen.getAllByRole("listitem");
    expect(within(first).queryByRole("form")).not.toBeInTheDocument();
    expect(within(second).getByRole("form", { name: "Editar llave" })).toBeInTheDocument();
    await click("Cancelar");
    expect(screen.getByRole("button", { name: "Editar @otra" })).toHaveFocus();
  });

  it("offers the first key when there is none", () => {
    setup({ keys: [] });
    expect(screen.getByRole("button", { name: "Agregar llave" })).toBeInTheDocument();
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
  });

  it("deletes one key after the designed confirmation, which names it", async () => {
    const { deleteAction } = setup();
    await click("Eliminar @otra");
    const dialog = screen.getByRole("alertdialog", { name: "¿Eliminar 1 llave Bre-B?" });
    expect(dialog).toHaveTextContent("@otra");
    expect(dialog).toHaveTextContent("La llave dejará de mostrarse a las deportistas. Los pagos ya enviados no cambian.");
    expect(dialog).toHaveTextContent(BREB_KEY_MESSAGES.lastKey);
    await act(async () => fireEvent.click(within(dialog).getByRole("button", { name: "Eliminar llave" })));
    expect(deleteAction).toHaveBeenCalledWith([KEYS[1].id]);
    await waitFor(() => expect(screen.getByRole("button", { name: "Agregar otra llave" })).toHaveFocus());
  });

  it("gives the focus back when the deletion is cancelled", async () => {
    const { deleteAction } = setup();
    await click("Eliminar @otra");
    await click("Cancelar");
    await waitFor(() => expect(screen.getByRole("button", { name: "Eliminar @otra" })).toHaveFocus());
    expect(deleteAction).not.toHaveBeenCalled();
  });

  it("keeps the dialog open when the last active key would be removed", async () => {
    setup({ deleteAction: vi.fn<BrebKeysManagerProps["deleteAction"]>().mockResolvedValue({ status: "last_key" }) });
    await click("Eliminar @3232940600");
    const dialog = screen.getByRole("alertdialog");
    await act(async () => fireEvent.click(within(dialog).getByRole("button", { name: "Eliminar llave" })));
    expect(within(dialog).getByRole("alert")).toHaveTextContent(BREB_KEY_MESSAGES.lastKey);
  });
});
