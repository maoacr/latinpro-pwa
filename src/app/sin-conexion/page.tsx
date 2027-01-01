import { cn } from "cn";
import { WifiOffIcon } from "lucide-react";
import type { Metadata } from "next";

import { shellBackground, shellGlass, shellSoftText } from "@/components/app-shell/shell-styles";
import { awardText } from "@/components/home/styles";
import { NoSignalRetry } from "@/components/offline/no-signal";

export const metadata: Metadata = {
  title: "Sin conexión",
  robots: { index: false },
};

/**
 * "Sin conexión" of the "Sistema movil/tablet/escritorio offline" artboards, for a device that
 * keeps nothing to read: nobody is signed in, or the copy was deleted. It has no data of
 * anybody, so public/sw.js keeps it always. The words of the artboard promise saved data, and
 * here there is none.
 */
export default function NoSignalPage() {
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
              awardText,
            )}
          >
            <WifiOffIcon aria-hidden="true" className="size-8.5" />
          </div>
          <h1 className="m-0 mt-2 font-display text-[1.875rem] leading-[1.05] uppercase italic md:text-4xl">
            Sin conexión
          </h1>
          <p className={cn("m-0 max-w-95 text-base leading-[1.55]", shellSoftText)}>
            Este dispositivo no tiene información guardada para ver sin señal. Cuando vuelva la conexión, la app sigue
            sola.
          </p>
          <NoSignalRetry />
        </section>
      </div>
    </main>
  );
}
