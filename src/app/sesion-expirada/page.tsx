import { cn } from "cn";
import type { Metadata } from "next";
import Link from "next/link";

import { Icon } from "@/components/app-shell/icons";
import {
  shellBackground,
  shellCyanText,
  shellFocus,
  shellGlass,
  shellSoftText,
} from "@/components/app-shell/shell-styles";
import { ForgetCopies } from "@/components/auth/forget-pages";
import { LOGIN_PATH } from "@/lib/auth/roles";

export const metadata: Metadata = {
  title: "Sesión expirada",
  robots: { index: false },
};

/**
 * "Tu sesión expiró" from the "Sistema movil/tablet/escritorio expired" artboards.
 * The proxy sends here a private route whose session cookie no longer yields a user.
 */
export default function SessionExpiredPage() {
  return (
    <main id="contenido" className={cn("flex flex-1 flex-col", shellBackground)}>
      <div aria-hidden="true" className="h-18 shrink-0 md:h-20" />
      <div className="flex flex-1 items-center justify-center p-6 md:p-12">
        <section
          className={cn(
            "flex w-full flex-col items-center gap-5 rounded-[2rem] bg-secondary/28 px-6 py-8 text-center md:w-130 md:px-12 md:py-14",
            shellGlass,
          )}
        >
          <div
            className={cn(
              "flex size-18 items-center justify-center rounded-[1.5rem] bg-secondary/28",
              shellGlass,
              shellCyanText,
            )}
          >
            <Icon name="lock" className="size-8.5" />
          </div>
          <h1 className="m-0 mt-2 font-display text-[1.875rem] leading-[1.05] uppercase italic md:text-4xl">
            Tu sesión expiró
          </h1>
          <p className={cn("m-0 max-w-95 text-base leading-[1.55]", shellSoftText)}>
            Por seguridad, vuelve a ingresar para continuar.
          </p>
          <div className="mt-2 flex w-full flex-wrap justify-center gap-3">
            <Link
              href={LOGIN_PATH}
              className={cn(
                "inline-flex h-14 w-full items-center justify-center rounded-full bg-linear-to-b from-[color-mix(in_srgb,var(--primary)_90%,var(--primary-foreground))] to-primary text-base leading-[normal] font-semibold text-primary-foreground no-underline shadow-[0_12px_30px_-8px] shadow-primary/60 inset-shadow-2xs inset-shadow-primary-foreground/30 md:w-auto md:min-w-45 md:px-8",
                shellFocus,
              )}
            >
              Ingresar
            </Link>
          </div>
          <ForgetCopies />
        </section>
      </div>
    </main>
  );
}
