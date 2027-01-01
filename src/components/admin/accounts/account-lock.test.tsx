import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { router, toast } = vi.hoisted(() => ({ router: { refresh: vi.fn() }, toast: { success: vi.fn() } }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("sonner", () => ({ toast }));

import type { AccountLock, LockedAccounts, UnlockResult } from "@/lib/auth/account-lock";

import { ALREADY_OPEN, AccountLockNote, UNLOCKED, UNLOCK_TEXT } from "./account-lock";
import { LockedAccountList, NONE_LOCKED } from "./locked-accounts";

const UNTIL = "2027-01-10T21:32:00Z";
const LATER = "2027-01-10T21:40:00Z";
const account = { failures: 6, until: UNTIL };

const press = (name: string, scope: ReturnType<typeof within> | typeof screen = screen) =>
  act(async () => {
    fireEvent.click(scope.getByRole("button", { name }));
  });

beforeEach(() => vi.clearAllMocks());

describe("AccountLockNote ('Admin · … · desbloquear cuenta', L97)", () => {
  function setup(lock: AccountLock | null, status: UnlockResult["status"] = "saved") {
    const action = vi.fn(async (): Promise<UnlockResult> => ({ status }));
    render(<AccountLockNote name="Ana Moreno" lock={lock} action={action} />);
    return action;
  }

  it("shows nothing when nothing keeps her out", () => {
    setup({ account: null, network: null });
    setup(null);
    expect(screen.queryByRole("region")).toBeNull();
  });

  it("says until when and opens it after asking", async () => {
    const action = setup({ account, network: null });
    expect(screen.getByRole("region", { name: "Bloqueo de ingreso" })).toHaveTextContent(
      "Cuenta bloqueada hasta las 16:326 intentos fallidos. Se abre sola a esa hora si nadie vuelve a intentarlo.",
    );
    await press("Desbloquear la cuenta de Ana Moreno");
    const dialog = screen.getByRole("alertdialog", { name: "¿Desbloquear la cuenta de Ana Moreno?" });
    expect(dialog).toHaveAccessibleDescription(UNLOCK_TEXT);
    expect(action).not.toHaveBeenCalled();
    await press("Desbloquear", within(dialog));
    expect(action).toHaveBeenCalledOnce();
    expect(toast.success).toHaveBeenCalledExactlyOnceWith(UNLOCKED);
    expect(router.refresh).toHaveBeenCalledOnce();
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it("says so when it had already opened", async () => {
    setup({ account, network: null }, "open");
    await press("Desbloquear la cuenta de Ana Moreno");
    await press("Desbloquear", within(screen.getByRole("alertdialog")));
    expect(toast.success).toHaveBeenCalledExactlyOnceWith(ALREADY_OPEN);
  });

  it("stays and explains an error", async () => {
    setup({ account, network: null }, "error");
    await press("Desbloquear la cuenta de Ana Moreno");
    await press("Desbloquear", within(screen.getByRole("alertdialog")));
    expect(screen.getByRole("alert")).toHaveTextContent("No pudimos desbloquear la cuenta.");
    expect(router.refresh).not.toHaveBeenCalled();
  });

  it("does not offer to open a network, and says what she can do meanwhile", () => {
    setup({ account: null, network: { until: LATER } });
    const note = screen.getByRole("region", { name: "Bloqueo de ingreso" });
    expect(note).toHaveTextContent("La red desde donde intentó ingresar está bloqueada hasta las 16:40");
    expect(note).toHaveTextContent("como los datos del celular");
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("with both, warns that the network still waits", async () => {
    setup({ account, network: { until: LATER } });
    await press("Desbloquear la cuenta de Ana Moreno");
    expect(screen.getByRole("alertdialog")).toHaveAccessibleDescription(
      `${UNLOCK_TEXT} Desde la red que usó, solo a partir de las 16:40.`,
    );
  });
});

describe("LockedAccountList ('Cuentas bloqueadas')", () => {
  const people = [
    { id: "a", role: "athlete", name: "Sofía Ramírez", failures: 5, until: UNTIL },
    { id: "b", role: "coach", name: "Ana Moreno", failures: 7, until: UNTIL },
    { id: "c", role: "admin", name: "Andrés Peña", failures: 5, until: UNTIL },
  ] as const;
  const locked = (change: Partial<LockedAccounts> = {}): LockedAccounts => ({
    accounts: [...people],
    networks: { count: 0, until: null },
    ...change,
  });

  it("has the three roles, each name to the page of the person", async () => {
    const unlock = vi.fn(async (): Promise<UnlockResult> => ({ status: "saved" }));
    render(<LockedAccountList locked={locked()} unlockAction={unlock} />);
    const list = within(screen.getByRole("region", { name: "Cuentas bloqueadas" }));
    expect(list.getAllByRole("link").map((link) => link.getAttribute("href"))).toEqual([
      "/admin/deportistas/a",
      "/admin/entrenadores/b",
      "/admin/configuracion/cuentas/c",
    ]);
    expect(list.getAllByRole("listitem")[1]).toHaveTextContent("Entrenador · 7 intentos fallidos · Bloqueada hasta las 16:32");
    expect(screen.queryByRole("region", { name: "Redes bloqueadas" })).toBeNull();
    await press("Desbloquear la cuenta de Andrés Peña");
    await press("Desbloquear", within(screen.getByRole("alertdialog")));
    expect(unlock).toHaveBeenCalledExactlyOnceWith("c");
  });

  it("explains a locked network even with no account", () => {
    render(<LockedAccountList locked={locked({ accounts: [], networks: { count: 1, until: LATER } })} unlockAction={vi.fn()} />);
    expect(screen.getByText(NONE_LOCKED)).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Redes bloqueadas" })).toHaveTextContent("1 red bloqueada hasta las 16:40");
  });
});
