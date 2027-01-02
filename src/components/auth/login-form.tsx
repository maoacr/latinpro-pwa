"use client";

import { cn } from "cn";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";

import {
  type LoginAction,
  loginResultMessage,
  requiredMessages,
} from "@/components/auth/login-schema";
import {
  loginFocus,
  loginGlass,
  loginLabelText,
  loginLinkText,
} from "@/components/auth/login-styles";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useActionCall } from "@/lib/actions/use-action-call";
import { whatsappUrl } from "@/lib/site";

type FieldErrors = { username?: string; password?: string };

/* Field of the design: 52 px tall, 16 px radius, translucent dark fill. The border
   uses the `input` token (ADR-0031) and errors keep the Input component styles. */
const fieldClass = cn(
  "h-control rounded-lg bg-background/50 px-4 text-base font-medium focus-visible:border-input focus-visible:ring-0",
  loginFocus,
);

const labelClass = cn("text-sm leading-[normal] font-semibold", loginLabelText);

const errorClass = "-mt-0.5 text-[0.8125rem] leading-[1.5] text-destructive-text";

/**
 * Login form of the Claude Design "Login" pages (S10): Usuario, Contraseña with
 * the "Ver" toggle, "¿Olvidaste tu contraseña?" (academy WhatsApp) and Ingresar.
 * Validates required fields inline and shows the action outcome in an alert.
 */
export function LoginForm({ action }: { action: LoginAction }) {
  const [errors, setErrors] = useState<FieldErrors>({});
  const [message, setMessage] = useState<string | null>(null);
  const { pending, run } = useActionCall();
  const [showPassword, setShowPassword] = useState(false);

  const formRef = useRef<HTMLFormElement>(null);
  const usernameRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const alertRef = useRef<HTMLDivElement>(null);

  const id = useId();
  const usernameId = `${id}-usuario`;
  const passwordId = `${id}-contrasena`;
  const usernameErrorId = `${usernameId}-error`;
  const passwordErrorId = `${passwordId}-error`;

  useEffect(() => {
    if (message) alertRef.current?.focus();
  }, [message]);

  // Next keeps visited routes alive (Activity): each visit starts clean, so after "Cerrar
  // sesión" nobody finds here the credentials of the person before.
  useLayoutEffect(() => {
    const form = formRef.current;
    return () => {
      form?.reset();
      setShowPassword(false);
      setErrors({});
      setMessage(null);
    };
  }, []);

  function clearError(field: keyof FieldErrors, value: string) {
    if (errors[field] && value.trim()) {
      setErrors((current) => ({ ...current, [field]: undefined }));
    }
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;

    const data = new FormData(event.currentTarget);
    const username = String(data.get("username") ?? "").trim();
    const password = String(data.get("password") ?? "").trim();

    const next: FieldErrors = {
      username: username ? undefined : requiredMessages.username,
      password: password ? undefined : requiredMessages.password,
    };
    setErrors(next);
    setMessage(null);

    if (next.username) {
      usernameRef.current?.focus();
      return;
    }
    if (next.password) {
      passwordRef.current?.focus();
      return;
    }

    const result = await run(() => action({ username, password }), { status: "unavailable" });
    if (result) setMessage(loginResultMessage(result));
  }

  return (
    <form
      ref={formRef}
      method="post"
      noValidate
      onSubmit={handleSubmit}
      className={cn(
        "flex flex-col gap-4.5 rounded-[1.75rem] bg-primary-foreground/5 p-6 shadow-[0_30px_60px_-30px] shadow-background/70 backdrop-blur-[26px] md:p-8 xl:p-10",
        loginGlass,
      )}
    >
      {message ? (
        <Alert ref={alertRef} tabIndex={-1} variant="destructive">
          <AlertTitle>{message}</AlertTitle>
        </Alert>
      ) : null}

      <div className="flex flex-col gap-2">
        <Label htmlFor={usernameId} className={labelClass}>
          Usuario
        </Label>
        <Input
          ref={usernameRef}
          id={usernameId}
          name="username"
          type="text"
          placeholder="Tu usuario"
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          aria-invalid={errors.username ? true : undefined}
          aria-describedby={errors.username ? usernameErrorId : undefined}
          onChange={(event) => clearError("username", event.target.value)}
          className={fieldClass}
        />
        {errors.username ? (
          <p id={usernameErrorId} className={errorClass}>
            {errors.username}
          </p>
        ) : null}
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor={passwordId} className={labelClass}>
          Contraseña
        </Label>
        <span className="relative block">
          <Input
            ref={passwordRef}
            id={passwordId}
            name="password"
            type={showPassword ? "text" : "password"}
            placeholder="Tu contraseña"
            autoComplete="current-password"
            aria-invalid={errors.password ? true : undefined}
            aria-describedby={errors.password ? passwordErrorId : undefined}
            onChange={(event) => clearError("password", event.target.value)}
            className={cn(fieldClass, "pr-14 md:pr-16")}
          />
          <button
            type="button"
            aria-label="Ver contraseña"
            aria-pressed={showPassword}
            onClick={() => setShowPassword((value) => !value)}
            className={cn(
              "absolute inset-y-0 right-1.5 my-auto size-10 cursor-pointer rounded-[0.75rem] bg-transparent text-[0.8125rem] leading-[normal] font-semibold text-muted-foreground",
              loginFocus,
            )}
          >
            Ver
          </button>
        </span>
        {errors.password ? (
          <p id={passwordErrorId} className={errorClass}>
            {errors.password}
          </p>
        ) : null}
      </div>

      <a
        href={whatsappUrl}
        target="_blank"
        rel="noopener noreferrer"
        className={cn(
          "-mt-1.5 self-end text-sm leading-[normal] font-semibold no-underline",
          loginLinkText,
          loginFocus,
        )}
      >
        ¿Olvidaste tu contraseña?
        <span className="sr-only"> (se abre en una pestaña nueva)</span>
      </a>

      <Button
        type="submit"
        loading={pending}
        className={cn(
          "min-h-control w-full rounded-full text-[1.0625rem] font-semibold shadow-[0_12px_30px_-8px] shadow-primary/60 inset-shadow-2xs inset-shadow-primary-foreground/30 focus-visible:outline-3 focus-visible:outline-offset-2",
        )}
      >
        Ingresar
      </Button>
    </form>
  );
}
