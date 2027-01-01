/* Addresses of "Cuentas de admin" and "Cuentas bloqueadas" (ADR-0036, L97), on their own so the shell does not load the rest. */

export const ADMINS_PATH = "/admin/configuracion/cuentas";
export const NEW_ADMIN_PATH = `${ADMINS_PATH}/nueva`;
export const adminPath = (id: string) => `${ADMINS_PATH}/${id}`;
export const adminDocumentPath = (id: string) => `${adminPath(id)}/documento`;
export const retireAdminPath = (id: string) => `${adminPath(id)}/baja`;
export const reactivateAdminPath = (id: string) => `${adminPath(id)}/reactivar`;

export const LOCKED_ACCOUNTS_PATH = "/admin/configuracion/bloqueadas";
