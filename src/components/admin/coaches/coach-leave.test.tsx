import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const router = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

import type { AccountLock } from "@/lib/auth/account-lock";
import { type DeleteCoachAction, type DeletionBlock, REPLACEMENT_REQUIRED, type RetireCoachValues } from "@/lib/coaches/leave";
import type { Coach } from "@/lib/coaches/manage-coach";
import type { Group } from "@/lib/groups/groups";
import type { ChangeResult, ConfirmableAction } from "@/lib/hours/hours";

import { BLOCK_TEXT, CoachAccess } from "./coach-access";
import { NO_OTHER_COACH, ReactivateCoachForm, RetireCoachForm, groupsText } from "./coach-leave-forms";

const G1 = "44444444-4444-4444-8444-444444444441";
const G2 = "44444444-4444-4444-8444-444444444442";
const DIEGO = "33333333-3333-4333-8333-333333333333";

const group = (id: string, name: string): Group => ({
  id,
  name,
  disciplineId: "g",
  discipline: "Gimnasia artística",
  hasLevels: true,
  levels: [2],
  recreational: false,
  coachId: "1",
  coachName: "Ana Moreno",
  slots: [{ weekday: 2, startsAt: "16:00", endsAt: "18:00" }],
});

const press = (name: string, within_: ReturnType<typeof within> | typeof screen = screen) =>
  act(async () => {
    fireEvent.click(within_.getByRole("button", { name }));
  });

beforeEach(() => router.push.mockReset());

describe("RetireCoachForm ('Admin · … · entrenador dar de baja')", () => {
  function setup({ groups = [group(G1, "Nivel 2"), group(G2, "Porras")], coaches = [{ id: DIEGO, name: "Diego Castro" }], results = [{ status: "saved" }] as ChangeResult[] } = {}) {
    const action = vi.fn<ConfirmableAction<RetireCoachValues>>();
    for (const result of results) action.mockResolvedValueOnce(result);
    render(<RetireCoachForm coachId="1" name="Ana Moreno" groups={groups} coaches={coaches} action={action} />);
    return action;
  }
  const choose = (label: string, value: string) =>
    fireEvent.change(screen.getByLabelText(label, { exact: true }), { target: { value } });
  const fill = () => {
    choose("Motivo", "city_change");
    choose("Quién sigue con Nivel 2", DIEGO);
    choose("Quién sigue con Porras", DIEGO);
  };
  const sent = { reasonKind: "city_change", reasonText: "", replacements: { [G1]: DIEGO, [G2]: DIEGO } };

  it("says how many groups she has, and when each one trains", () => {
    setup();
    expect(screen.getByRole("heading", { name: "¿Dar de baja a Ana Moreno?" })).toBeInTheDocument();
    expect(screen.getByText("Tiene 2 grupos asignados. Elige quién sigue con cada uno.")).toBeInTheDocument();
    expect(screen.getByLabelText("Quién sigue con Nivel 2")).toHaveAccessibleDescription("Martes · 16:00");
    expect(groupsText(1)).toBe("Tiene 1 grupo asignado. Elige quién sigue con él.");
  });

  it("asks for the reason and for a coach for every group before sending", async () => {
    const action = setup();
    choose("Quién sigue con Porras", DIEGO);
    await press("Dar de baja");
    const summary = screen.getByRole("alert");
    expect(summary).toHaveFocus();
    expect(within(summary).getAllByRole("link").map((link) => link.textContent)).toEqual([
      "Motivo: Selecciona un motivo.",
      `Quién sigue con Nivel 2: ${REPLACEMENT_REQUIRED}`,
    ]);
    choose("Quién sigue con Nivel 2", DIEGO);
    expect(screen.queryByText(REPLACEMENT_REQUIRED)).toBeNull();
    expect(action).not.toHaveBeenCalled();
  });

  it("sends the reason and the groups, and goes back to the list", async () => {
    const action = setup();
    fill();
    await press("Dar de baja");
    expect(action).toHaveBeenCalledExactlyOnceWith(sent, null);
    expect(router.push).toHaveBeenCalledExactlyOnceWith("/admin/entrenadores");
  });

  it("shows the booked classes that are lost and sends exactly those (ADR-0038)", async () => {
    const booked = { id: "k1", athleteName: "Sofía Ramírez", coachName: "Ana Moreno", date: "2027-01-08", startsAt: "10:00", endsAt: "11:00", keepsClass: true };
    const affected = { classes: [booked], groupClasses: [], groups: [] } as unknown as Extract<ChangeResult, { status: "confirm" }>["affected"];
    const action = setup({ results: [{ status: "confirm", affected }, { status: "saved" }] });
    fill();
    await press("Dar de baja");
    const dialog = within(screen.getByRole("alertdialog"));
    expect(dialog.getByText("Sofía Ramírez")).toBeInTheDocument();
    expect(router.push).not.toHaveBeenCalled();
    await press("Confirmar cambio", dialog);
    expect(action).toHaveBeenLastCalledWith(sent, { classIds: ["k1"], makeup: null });
    expect(router.push).toHaveBeenCalledOnce();
  });

  it("without groups only asks for the reason", () => {
    setup({ groups: [], coaches: [] });
    expect(screen.getAllByRole("combobox")).toHaveLength(1);
    expect(screen.getByText("No tiene grupos asignados.")).toBeInTheDocument();
  });

  it("explains what to do when nobody else can take her groups", () => {
    setup({ coaches: [] });
    expect(screen.getByRole("note")).toHaveTextContent(NO_OTHER_COACH);
    expect(screen.queryByRole("button", { name: "Dar de baja" })).toBeNull();
    expect(screen.getByRole("link", { name: "Nuevo entrenador" })).toHaveAttribute("href", "/admin/entrenadores/nuevo");
  });
});

describe("ReactivateCoachForm", () => {
  it("shows why she left, brings her back and returns to her screen", async () => {
    const action = vi.fn(async (): Promise<ChangeResult> => ({ status: "saved" }));
    render(<ReactivateCoachForm coachId="1" name="Ana Moreno" reason="Cambio de ciudad" action={action} />);
    expect(screen.getByRole("region", { name: "Estado actual" })).toHaveTextContent("Cambio de ciudad");
    await press("Reactivar");
    expect(router.push).toHaveBeenCalledExactlyOnceWith("/admin/entrenadores/1");
  });

  it("stays and explains an error", async () => {
    render(
      <ReactivateCoachForm coachId="1" name="Ana Moreno" reason="Lesión" action={async () => ({ status: "error", message: "No se pudo" })} />,
    );
    await press("Reactivar");
    expect(screen.getByRole("alert")).toHaveTextContent("No se pudo");
    expect(router.push).not.toHaveBeenCalled();
  });
});

describe("CoachAccess", () => {
  const OPEN: AccountLock = { account: null, network: null };
  const coach: Coach = {
    id: "1",
    username: "anamoreno",
    firstName: "Ana",
    secondName: null,
    firstSurname: "Moreno",
    secondSurname: null,
    docType: "CC",
    docNumber: "1023456789",
    photoPath: null,
    phone: null,
    status: "active",
    reason: null,
  };
  function setup({ block = null, lock = OPEN, override = {}, status = "deleted" }: { block?: DeletionBlock | null; lock?: AccountLock | null; override?: Partial<Coach>; status?: Awaited<ReturnType<DeleteCoachAction>>["status"] } = {}) {
    const deleteAction = vi.fn<DeleteCoachAction>(async () => ({ status }));
    render(<CoachAccess coach={{ ...coach, ...override }} lock={lock} block={block} deleteAction={deleteAction} />);
    return deleteAction;
  }

  it("opens the correction of the document, also of one who left (L86)", () => {
    setup({ override: { status: "retired", reason: "Lesión" } });
    expect(screen.getByRole("link", { name: "Corregir documento de Ana Moreno" })).toHaveAttribute("href", "/admin/entrenadores/1/documento");
  });

  it("says whether failed attempts keep her out, and nothing when she has no access (L97)", () => {
    setup();
    expect(screen.getByText("Sin bloqueos")).toBeInTheDocument();
    cleanup();
    setup({ lock: { account: { failures: 5, until: "2027-01-10T21:32:00Z" }, network: null } });
    expect(screen.getByText("Cuenta bloqueada hasta las 16:32")).toBeInTheDocument();
    cleanup();
    setup({ lock: null, override: { status: "retired", reason: "Lesión" } });
    expect(screen.queryByText("Ingreso")).toBeNull();
  });

  it("offers to let an active coach go", () => {
    setup();
    expect(screen.getByRole("link", { name: "Dar de baja a Ana Moreno" })).toHaveAttribute("href", "/admin/entrenadores/1/baja");
    expect(screen.queryByRole("link", { name: /Reactivar/ })).toBeNull();
  });

  it("offers to bring back one who left, with the reason", () => {
    setup({ override: { status: "retired", reason: "Lesión" } });
    expect(screen.getByRole("link", { name: "Reactivar a Ana Moreno" })).toHaveAttribute("href", "/admin/entrenadores/1/reactivar");
    expect(screen.getByText("Lesión")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Dar de baja/ })).toBeNull();
  });

  it("asks before deleting, and goes back to the list", async () => {
    const deleteAction = setup();
    await press("Eliminar a Ana Moreno");
    const dialog = within(screen.getByRole("alertdialog", { name: "¿Eliminar a Ana Moreno?" }));
    expect(deleteAction).not.toHaveBeenCalled();
    await press("Eliminar entrenador", dialog);
    expect(deleteAction).toHaveBeenCalledOnce();
    expect(router.push).toHaveBeenCalledExactlyOnceWith("/admin/entrenadores");
  });

  it.each(["history", "groups"] as const)("says why she cannot be deleted: %s", (block) => {
    setup({ block });
    expect(screen.getByText(BLOCK_TEXT[block])).toBeInTheDocument();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("explains it too when it changes meanwhile", async () => {
    setup({ status: "history" });
    await press("Eliminar a Ana Moreno");
    await press("Eliminar entrenador");
    expect(screen.getByRole("alert")).toHaveTextContent(BLOCK_TEXT.history);
    expect(router.push).not.toHaveBeenCalled();
  });
});
