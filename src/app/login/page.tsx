import { cn } from "cn";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";

import { login } from "@/app/login/actions";
import { ForgetPages } from "@/components/auth/forget-pages";
import { LoginForm } from "@/components/auth/login-form";
import {
  loginFocus,
  loginGlass,
  loginLabelText,
  loginLinkText,
} from "@/components/auth/login-styles";
import { siteName, whatsappUrl } from "@/lib/site";

export const metadata: Metadata = {
  title: "Ingresar",
  robots: { index: false },
};

/**
 * Login screen built from the Claude Design pages "Login · móvil" (390 px),
 * "Login · tablet" (768 px, `md`) and "Login · escritorio" (1440 px, `xl`), with the
 * owner-approved adjustments of S10 (Usuario instead of email, WhatsApp help).
 */
export default function LoginPage() {
  return (
    <main
      id="contenido"
      className="relative isolate flex flex-1 flex-col overflow-hidden bg-[radial-gradient(ellipse_at_80%_4%,var(--secondary)_0%,var(--background)_55%)]"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-0 overflow-hidden"
      >
        <div className="absolute top-[360px] -left-[140px] size-[340px] rounded-full bg-primary opacity-28 blur-[90px] md:top-[420px] md:-left-[180px] md:size-[520px] md:opacity-26 md:blur-[120px] xl:top-[260px] xl:-left-[200px] xl:size-[620px] xl:opacity-28 xl:blur-[130px]" />
        <div className="absolute top-[620px] -right-[100px] size-[260px] rounded-full bg-secondary opacity-80 blur-[90px] md:top-[640px] md:-right-[140px] md:size-[380px] md:blur-[110px] xl:top-[420px] xl:-right-[120px] xl:size-[460px]" />
      </div>

      <div className="relative z-1 flex flex-1 flex-col px-6 pt-4 pb-6 md:px-12 md:pt-6 md:pb-10 xl:px-24 xl:pb-12">
        <nav
          className={cn(
            "flex h-14 items-center justify-between rounded-full bg-secondary/28 pr-2 pl-2.5 backdrop-blur-[24px] md:h-16 md:px-2.5 xl:h-18 xl:px-3.5",
            loginGlass,
          )}
        >
          <Link
            href="/"
            aria-label="Volver al inicio"
            className={cn(
              "flex size-11 items-center justify-center rounded-full text-lg leading-[normal] font-semibold text-foreground no-underline md:hidden",
              loginFocus,
            )}
          >
            ←
          </Link>
          <span
            className={cn(
              "text-[0.9375rem] leading-[normal] font-semibold md:hidden",
              loginLabelText,
            )}
          >
            Iniciar sesión
          </span>
          <span aria-hidden="true" className="w-11 md:hidden" />

          <Image
            src="/brand/latinpro-icon.webp"
            alt={siteName}
            width={192}
            height={192}
            className="hidden size-11 md:block xl:size-12"
          />
          <Link
            href="/"
            className={cn(
              "hidden h-11 items-center rounded-full px-5 text-[0.9375rem] leading-[normal] font-semibold no-underline md:flex xl:px-5.5",
              loginLabelText,
              loginFocus,
            )}
          >
            Volver al inicio
          </Link>
        </nav>

        <div className="contents xl:grid xl:flex-1 xl:grid-cols-[1fr_480px] xl:items-center xl:gap-24">
          <div className="mt-10 text-center md:mt-16 xl:mt-0 xl:text-left">
            <Image
              src="/brand/latinpro-logo.webp"
              alt={siteName}
              width={1520}
              height={507}
              preload
              fetchPriority="high"
              sizes="(min-width: 80rem) 620px, (min-width: 48rem) 400px, 300px"
              className="mx-auto block h-auto w-[300px] max-w-full md:w-[400px] xl:mx-0 xl:-ml-3.5 xl:w-[620px] xl:max-w-[calc(100%+0.875rem)]"
            />
            <h1 className="mt-5.5 font-display text-[1.875rem] leading-none uppercase italic md:mt-7 md:text-[2.5rem] xl:mt-9 xl:text-[3.5rem]">
              Bienvenida de vuelta
            </h1>
            <p className="mx-auto mt-2.5 max-w-[300px] text-[0.9375rem] leading-[1.5] text-muted-foreground md:mt-3 md:max-w-[420px] md:text-[1.0625rem] xl:hidden">
              Entra con el usuario que te dio la academia.
            </p>
            <p className="mt-4 hidden max-w-[520px] text-lg leading-[1.55] text-muted-foreground xl:block">
              Entra con el usuario que te dio la academia para revisar tu plan,
              tus pagos y tus torneos.
            </p>
          </div>

          <div className="contents xl:block">
            <div className="mt-8 md:mx-auto md:mt-10 md:w-full md:max-w-[460px] xl:mt-0 xl:max-w-none">
              <LoginForm action={login} />
              <ForgetPages />
            </div>

            <p className="mt-auto text-center text-[0.9375rem] leading-[1.5] text-muted-foreground md:pt-8 xl:mt-7 xl:pt-0">
              ¿Aún no tienes acceso?
              <br />
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={cn("font-semibold underline", loginLinkText, loginFocus)}
              >
                Escríbenos por WhatsApp
                <span className="sr-only"> (se abre en una pestaña nueva)</span>
              </a>
            </p>
          </div>
        </div>
      </div>
    </main>
  );
}
