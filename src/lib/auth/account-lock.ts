import type { AppRole } from "./roles";

/*
 * What the admin sees of the locks of the login (ADR-0007, ADR-0036, L97), shared by the screens
 * and the server. An account locks with its own failures, and the admin can open it. A network
 * locks with the failures of everybody who uses it, and only opens on its own.
 */

/** ISO moments. Null when that lock is not there. */
export type AccountLock = {
  account: { failures: number; until: string } | null;
  network: { until: string } | null;
};

export type LockedAccount = { id: string; role: AppRole; name: string; failures: number; until: string };

export type LockedAccounts = {
  accounts: LockedAccount[];
  networks: { count: number; until: string | null };
};

export type UnlockResult = { status: "saved" | "open" | "not-found" | "forbidden" | "error" };
export type UnlockAction = () => Promise<UnlockResult>;

const TIME = new Intl.DateTimeFormat("en-GB", {
  timeZone: "America/Bogota",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** "16:32" in Bogotá, rounded up: at that time it is open. */
export const openTime = (until: string) => TIME.format(new Date(Math.ceil(Date.parse(until) / 60_000) * 60_000));

/** "1 intento fallido", "6 intentos fallidos". */
export const failuresText = (count: number) => (count === 1 ? "1 intento fallido" : `${count} intentos fallidos`);

export const NO_LOCK = "Sin bloqueos";

/** "Ingreso" of a person: whether something keeps her out, and until when. */
export function lockText({ account, network }: AccountLock): string {
  if (account) return `Cuenta bloqueada hasta las ${openTime(account.until)}`;
  return network ? `Red bloqueada hasta las ${openTime(network.until)}` : NO_LOCK;
}

/** "1 cuenta bloqueada por intentos fallidos." */
export const lockedCountText = (count: number) =>
  count === 1 ? "1 cuenta bloqueada por intentos fallidos." : `${count} cuentas bloqueadas por intentos fallidos.`;

/** "1 red bloqueada hasta las 16:40" */
export function networksText({ count, until }: LockedAccounts["networks"]): string | null {
  if (!count || !until) return null;
  return `${count === 1 ? "1 red bloqueada" : `${count} redes bloqueadas`} hasta las ${openTime(until)}`;
}

export const NETWORK_TEXT =
  "Pasa con muchos intentos fallidos desde un mismo internet. Protege todas las cuentas, así que no se abre desde aquí. Mientras tanto se puede ingresar desde otra red, como los datos del celular.";
