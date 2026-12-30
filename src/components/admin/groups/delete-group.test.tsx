import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const router = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

import type { DeleteGroupAction, DeleteGroupResult } from "@/lib/groups/schema";

import { DELETE_ERROR, DeleteGroup, deleteGroupText } from "./delete-group";

function setup(result: DeleteGroupResult = { status: "deleted" }) {
  const action = vi.fn<DeleteGroupAction>(async () => result);
  render(<DeleteGroup name="Nivel 2 tarde" athletes={12} action={action} />);
  fireEvent.click(screen.getByRole("button", { name: "Borrar grupo" }));
  return action;
}

const confirm = () =>
  act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Borrar grupo" }));
  });

beforeEach(() => router.push.mockReset());

describe("DeleteGroup ('Admin · … · grupo borrar')", () => {
  it("asks before deleting, with the number of athletes", () => {
    const action = setup();
    expect(screen.getByRole("alertdialog", { name: "¿Borrar el grupo Nivel 2 tarde?" })).toHaveAccessibleDescription(
      "Hay 12 deportistas en este grupo. Ellas dejarán de tener esta clase. No se puede deshacer.",
    );
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(action).not.toHaveBeenCalled();
  });

  it("deletes on confirmation and goes back to the schedule", async () => {
    const action = setup();
    await confirm();
    expect(action).toHaveBeenCalledOnce();
    expect(router.push).toHaveBeenCalledExactlyOnceWith("/admin/horarios");
  });

  it.each([
    ["error", DELETE_ERROR],
    ["not-found", "Este grupo ya no existe."],
  ] as const)("keeps the dialog open on %s", async (status, message) => {
    setup({ status });
    await confirm();
    expect(screen.getByRole("alert")).toHaveTextContent(message);
    expect(router.push).not.toHaveBeenCalled();
  });

  it("writes one athlete and none in natural Spanish", () => {
    expect(deleteGroupText(1)).toBe(
      "Hay 1 deportista en este grupo. Ella dejará de tener esta clase. No se puede deshacer.",
    );
    expect(deleteGroupText(0)).toBe("No hay deportistas en este grupo. No se puede deshacer.");
  });
});
