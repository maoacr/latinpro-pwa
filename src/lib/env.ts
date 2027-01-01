import { z } from "zod";

/**
 * Environment variables, validated with zod and split in two (ADR-0015, ADR-0020):
 *
 * - Public: `NEXT_PUBLIC_*`, inlined into the browser bundle by Next.js.
 * - Server-only: never exposed to the browser. The service role key is read lazily,
 *   only when a server module asks for it.
 *
 * Both readers are functions so a missing variable fails where it is used, with an
 * error that names it, instead of at import time.
 */

type EnvSource = Record<string, string | undefined>;

/** Empty strings count as missing (a blank line in `.env` is not a value). */
const required = z.preprocess(
  (value) => (value === "" ? undefined : value),
  z.string(),
);
const optional = z.preprocess(
  (value) => (value === "" ? undefined : value),
  z.string().optional(),
);

const publicSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: required.pipe(z.url()),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: required,
  NEXT_PUBLIC_SITE_URL: optional.pipe(z.url().optional()),
});

const serverSchema = z.object({
  SUPABASE_SERVICE_ROLE_KEY: required,
});

export type PublicEnv = z.infer<typeof publicSchema>;
export type ServerEnv = z.infer<typeof serverSchema>;

function parse<T extends z.ZodObject>(schema: T, source: EnvSource): z.infer<T> {
  const result = schema.safeParse(source);
  if (result.success) return result.data;

  const messages = result.error.issues.map((issue) => {
    const name = String(issue.path[0]);
    const value = source[name];
    return value === undefined || value === ""
      ? `Missing environment variable ${name}`
      : `Invalid environment variable ${name}: ${issue.message}`;
  });
  throw new Error([...new Set(messages)].join("\n"));
}

/**
 * Public variables. Each `process.env.NEXT_PUBLIC_*` is referenced literally so
 * Next.js can inline it into the browser bundle.
 */
export function getPublicEnv(
  source: EnvSource = {
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
  },
): PublicEnv {
  return parse(publicSchema, source);
}

/**
 * Server-only variables. Call only from server code (see `src/lib/supabase/admin.ts`,
 * which imports `server-only`). The service role key must never reach the browser.
 */
export function getServerEnv(
  source: EnvSource = {
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
  },
): ServerEnv {
  return parse(serverSchema, source);
}

const jobSecret = required.pipe(z.string().min(16));

const senderSchema = z.object({
  NEXT_PUBLIC_VAPID_PUBLIC_KEY: required,
  VAPID_PRIVATE_KEY: required,
  VAPID_SUBJECT: required,
  CRON_SECRET: jobSecret,
});

export type SenderEnv = z.infer<typeof senderSchema>;

/**
 * Server-only variables of the phone notices (ADR-0039), or null where they are not set,
 * as in the previews: there the notices stay in the app and no phone gets them.
 */
export function getSenderEnv(
  source: EnvSource = {
    NEXT_PUBLIC_VAPID_PUBLIC_KEY: process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY,
    VAPID_PRIVATE_KEY: process.env.VAPID_PRIVATE_KEY,
    VAPID_SUBJECT: process.env.VAPID_SUBJECT,
    CRON_SECRET: process.env.CRON_SECRET,
  },
): SenderEnv | null {
  return senderSchema.safeParse(source).data ?? null;
}

/** Server-only secret of the scheduled jobs (ADR-0028), or null where it is not set, as in the previews. */
export function getJobSecret(source: EnvSource = { CRON_SECRET: process.env.CRON_SECRET }): string | null {
  return jobSecret.safeParse(source.CRON_SECRET).data ?? null;
}
