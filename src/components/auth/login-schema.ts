import { z } from "zod";

/**
 * Login input shape (ADR-0006, ADR-0007, ADR-0015): username and ID document
 * as password. Both are trimmed and required; lengths are bounded so the
 * server never processes oversized payloads.
 */
export const loginInputSchema = z.object({
  username: z.string().trim().min(1).max(64),
  password: z.string().trim().min(1).max(64),
});

export type LoginInput = z.infer<typeof loginInputSchema>;

/** Outcome of a login attempt, shaped to what the form renders (never raw auth data). */
export type LoginResult =
  | { status: "ok" }
  | { status: "invalid" }
  | { status: "locked"; minutes: number }
  | { status: "inactive" }
  | { status: "unavailable" };

export type LoginAction = (input: LoginInput) => Promise<LoginResult>;

/** Inline required-field messages (S10). */
export const requiredMessages = {
  username: "Escribe tu usuario.",
  password: "Escribe tu contraseña.",
} as const;

/**
 * Alert text for a failed attempt (S10). The invalid message is generic so it
 * never reveals whether the username exists (ADR-0007). Returns null on success.
 */
export function loginResultMessage(result: LoginResult): string | null {
  switch (result.status) {
    case "ok":
      return null;
    case "invalid":
      return "Usuario o contraseña incorrectos.";
    case "locked":
      return `Demasiados intentos. Intenta de nuevo en ${result.minutes} minutos.`;
    case "inactive":
      return "Tu cuenta no está activa. Escríbenos por WhatsApp.";
    case "unavailable":
      return "No pudimos conectar. Revisa tu conexión e inténtalo de nuevo.";
  }
}
