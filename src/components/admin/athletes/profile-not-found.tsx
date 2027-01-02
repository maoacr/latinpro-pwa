import { cn } from "cn";
import Link from "@/components/navigation/app-link";

import { shellGlass } from "@/components/app-shell/shell-styles";
import { ROLE_HOME } from "@/lib/auth/roles";

import { pageSubtitle, primaryButton } from "./styles";

/*
 * "Sistema movil|tablet|escritorio 404" inside the admin structure: shown for an
 * unknown athlete id (S8). Card: glass with a secondary gradient, the cyan "404",
 * "Página no encontrada", the text and "Ir al inicio" (the home of the role).
 */

export const NOT_FOUND_TITLE = "Página no encontrada";
export const NOT_FOUND_TEXT = "La dirección no existe o ya no está disponible.";

export function ProfileNotFound({ homeHref = ROLE_HOME.admin }: { homeHref?: string }) {
  return (
    <div className="flex flex-1 items-center justify-center py-6">
      <section
        aria-labelledby="perfil-no-encontrado"
        className={cn(
          "flex w-full max-w-[22.5rem] flex-col items-center gap-4 rounded-[1.75rem] bg-[linear-gradient(180deg,var(--secondary),color-mix(in_srgb,var(--secondary)_35%,var(--background)))] p-6 text-center md:max-w-md md:p-8",
          shellGlass,
        )}
      >
        <p
          aria-hidden="true"
          className="m-0 font-display text-[5.5rem] leading-none text-accent uppercase italic"
        >
          404
        </p>
        <h2
          id="perfil-no-encontrado"
          className="m-0 font-display text-[1.75rem] leading-[1.1] font-normal uppercase italic"
        >
          {NOT_FOUND_TITLE}
        </h2>
        <p className={cn(pageSubtitle, "mt-0")}>{NOT_FOUND_TEXT}</p>
        <Link href={homeHref} className={cn(primaryButton, "mt-2 w-full")}>
          Ir al inicio
        </Link>
      </section>
    </div>
  );
}
