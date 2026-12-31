"use client";

import { cn } from "cn";
import { Dialog } from "radix-ui";

import { pageTitle, primaryButton, secondaryButton, sheet } from "./styles";

type LegalText = { kind: string; version: number; title: string; body: string };

/** "Leer el texto completo" ("terminos texto completo"): the legal texts, with their versions. */
export function FullText({ documents }: { documents: LegalText[] }) {
  return (
    <Dialog.Root>
      <Dialog.Trigger type="button" className={cn(secondaryButton, "w-full")}>
        Leer el texto completo
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-background/70" />
        <Dialog.Content
          aria-describedby={undefined}
          className={cn(
            sheet,
            "fixed inset-x-0 bottom-0 z-50 max-h-[92dvh] overflow-y-auto md:inset-x-auto md:top-1/2 md:bottom-auto md:left-1/2 md:-translate-x-1/2 md:-translate-y-1/2",
          )}
        >
          <Dialog.Title className={pageTitle}>Texto completo</Dialog.Title>
          <div className="mt-4 flex flex-col gap-6">
            {documents.map((document) => (
              <section key={document.kind} aria-labelledby={`texto-${document.kind}`}>
                <h2 id={`texto-${document.kind}`} className="m-0 text-base leading-[1.4] font-bold">
                  {document.title}
                </h2>
                <p className="m-0 mt-1 text-[0.9375rem] leading-[1.5] text-muted-foreground">
                  Versión {document.version}
                </p>
                <p className="m-0 mt-3 text-[0.9375rem] leading-[1.55] whitespace-pre-line text-foreground">
                  {document.body}
                </p>
              </section>
            ))}
          </div>
          <div className="mt-7 flex flex-col gap-4">
            <Dialog.Close className={cn(primaryButton, "w-full")}>Entendido</Dialog.Close>
            <Dialog.Close className={cn(secondaryButton, "w-full")}>Volver</Dialog.Close>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
