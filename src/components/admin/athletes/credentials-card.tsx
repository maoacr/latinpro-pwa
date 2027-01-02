"use client";

import { cn } from "cn";
import Link from "@/components/navigation/app-link";
import { useEffect, useRef } from "react";
import { toast } from "sonner";

import { shellGlass } from "@/components/app-shell/shell-styles";
import {
  iconButton,
  note,
  pageSubtitle,
  pageTitle,
  rowMeta,
  secondaryButton,
  sectionCard,
} from "./styles";

/*
 * "Admin · movil|tablet|escritorio · deportista credencial", shown once right after
 * an account is created (athletes and coaches). Business overrides (ADR-0006, ADR-0007, ADR-0036): the
 * password is never shown, copied or shared; the card states that it is the document
 * number. Copying the username confirms with the "Usuario copiado" toast.
 */

export const PASSWORD_HINT = "La contraseña es el número de documento.";
export const COPIED_TOAST = "Usuario copiado";
export const COPY_FAILED_TOAST = "No pudimos copiar el usuario.";

function CheckIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="size-10.5"
    >
      <circle cx="12" cy="12" r="10" />
      <path d="M8 12l3 3 5-6" />
    </svg>
  );
}

function CopyIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="size-4.5"
    >
      <rect x="9" y="9" width="13" height="13" rx="2" />
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
    </svg>
  );
}

/** What each role says on its card, and where the admin goes next. */
export type CredentialsCopy = {
  title: string;
  text: string;
  note: string;
  back: { href: string; label: string };
};

export function CredentialsCard({ username, copy }: { username: string; copy: CredentialsCopy }) {
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  async function copyUsername() {
    try {
      await navigator.clipboard.writeText(username);
      toast.success(COPIED_TOAST);
    } catch {
      toast.error(COPY_FAILED_TOAST);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <h2 className={pageTitle}>Credencial</h2>

      <section className={sectionCard} aria-labelledby="credencial-creada">
        <div className="flex flex-col items-center gap-6 text-center">
          <div
            className={cn(
              "flex size-22 items-center justify-center rounded-[1.75rem] bg-secondary/28 text-[color-mix(in_srgb,var(--accent)_50%,var(--primary-foreground))]",
              shellGlass,
            )}
          >
            <CheckIcon />
          </div>
          <div>
            <h3
              id="credencial-creada"
              ref={headingRef}
              tabIndex={-1}
              className="m-0 font-display text-[1.75rem] leading-[1.1] font-normal uppercase italic outline-none"
            >
              {copy.title}
            </h3>
            <p className={pageSubtitle}>{copy.text}</p>
          </div>
        </div>
      </section>

      <section className={sectionCard} aria-label="Credenciales de acceso">
        <div className="flex items-center justify-between gap-4 border-b border-primary-foreground/8 py-4 md:pt-0">
          <div className="flex min-w-0 flex-col gap-1">
            <span className={rowMeta}>Usuario</span>
            <span className="truncate text-[0.9375rem] leading-[normal] font-semibold text-foreground">
              {username}
            </span>
          </div>
          <button
            type="button"
            aria-label="Copiar usuario"
            onClick={copyUsername}
            className={iconButton}
          >
            <CopyIcon />
          </button>
        </div>
        <div className="flex flex-col gap-1 py-4 md:pb-0">
          <span className={rowMeta}>Contraseña</span>
          <span className="text-[0.9375rem] leading-[normal] font-semibold text-foreground">
            {PASSWORD_HINT}
          </span>
        </div>
      </section>

      <div role="note" className={note}>
        {copy.note}
      </div>

      <div className="mt-6 flex flex-col gap-4 md:flex-row">
        <Link href={copy.back.href} className={cn(secondaryButton, "w-full md:w-auto")}>
          {copy.back.label}
        </Link>
      </div>
    </div>
  );
}
