/*
 * Bre-B transfer keys of Settings (P4c / S4; ADR-0034 L42, L60, docs L61): the admin adds,
 * edits (optional label, key, optional account holder) and deletes keys; at least one
 * active key must remain (trigger breb_keys_keep_one_active). Same limits as the columns:
 * account_holder up to 120 characters (migration 20261230090000); key and label are
 * bounded here to keep the payment screen readable.
 */

export const SETTINGS_PATH = "/admin/configuracion";

export const BREB_KEY_MESSAGES = {
  keyRequired: "Escribe la llave Bre-B.",
  keyTooLong: "La llave puede tener hasta 80 caracteres.",
  labelTooLong: "La etiqueta puede tener hasta 60 caracteres.",
  accountHolderTooLong: "El titular puede tener hasta 120 caracteres.",
  duplicate: "Esa llave ya está registrada.",
  lastKey: "Debe quedar al menos una llave activa.",
} as const;

export type BrebKeyFormValues = { label: string; key: string; accountHolder: string };
export type BrebKeyInput = { label: string | null; key: string; accountHolder: string | null };
export type BrebKeyErrors = Partial<Record<keyof BrebKeyFormValues, string>>;

const clean = (value: unknown) => (typeof value === "string" ? value.trim() : "");

export function parseBrebKeyForm(
  values: Partial<BrebKeyFormValues>,
): { ok: true; value: BrebKeyInput } | { ok: false; errors: BrebKeyErrors } {
  const label = clean(values.label);
  const key = clean(values.key);
  const accountHolder = clean(values.accountHolder);
  const errors: BrebKeyErrors = {};
  if (label.length > 60) errors.label = BREB_KEY_MESSAGES.labelTooLong;
  if (!key) errors.key = BREB_KEY_MESSAGES.keyRequired;
  else if (key.length > 80) errors.key = BREB_KEY_MESSAGES.keyTooLong;
  if (accountHolder.length > 120) errors.accountHolder = BREB_KEY_MESSAGES.accountHolderTooLong;
  if (Object.keys(errors).length) return { ok: false, errors };
  return { ok: true, value: { label: label || null, key, accountHolder: accountHolder || null } };
}

/** "¿Eliminar 2 llaves Bre-B?" ("Admin · movil · configuracion llave eliminar"). */
export function deleteKeysTitle(count: number): string {
  return `¿Eliminar ${count} ${count === 1 ? "llave" : "llaves"} Bre-B?`;
}
