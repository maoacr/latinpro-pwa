/*
 * Pure parts of scripts/check-db-url.ts: decides whether a URL can be used to push
 * migrations from GitHub Actions. Messages never contain the URL or its password.
 */

export type DbUrlCheck = { ok: true; projectRef: string; password: string } | { ok: false; error: string };

const POOLER_HOST_SUFFIX = ".pooler.supabase.com";
const SESSION_MODE_PORT = "5432";
const POOLER_USER = /^postgres\.([a-z0-9]+)$/;

const refuse = (error: string): DbUrlCheck => ({ ok: false, error });

/** The Session Pooler URL is the only one that works: IPv4 and session mode (ADR-0032). */
export function checkDbUrl(value: string | undefined): DbUrlCheck {
  if (!value) return refuse("Falta el secreto SUPABASE_DB_URL en este entorno de GitHub.");
  if (!URL.canParse(value)) return refuse("SUPABASE_DB_URL no es una URL válida.");

  const url = new URL(value);
  const projectRef = POOLER_USER.exec(url.username)?.[1];
  if (!url.hostname.endsWith(POOLER_HOST_SUFFIX) || url.port !== SESSION_MODE_PORT || !projectRef) {
    return refuse("SUPABASE_DB_URL debe ser la URL de Session pooler, con el puerto 5432.");
  }
  if (!url.password || value.includes("[YOUR-PASSWORD]")) {
    return refuse("SUPABASE_DB_URL no tiene la contraseña de la base.");
  }
  return { ok: true, projectRef, password: url.password };
}
