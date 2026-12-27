"use client";

import Image from "next/image";
import { useState } from "react";

import { WhatsAppLink } from "@/components/landing/whatsapp-link";
import { Button } from "@/components/ui/button";
import { siteName } from "@/lib/site";

/**
 * Hero of the landing. The headline caret blinks while motion is allowed; the
 * "Pausar textos" toggle stops it (WCAG 2.2.2). With prefers-reduced-motion the
 * caret is static and the toggle is hidden because nothing moves.
 */
export function Hero() {
  const [paused, setPaused] = useState(false);

  return (
    <section
      aria-labelledby="titulo-principal"
      data-text-motion={paused ? "paused" : "running"}
      className="flex flex-col items-center px-6 pt-18 text-center md:min-h-[50rem] md:justify-center md:px-24 md:pt-0 md:pb-24"
    >
      <Image
        src="/brand/latinpro-logo.webp"
        alt={siteName}
        width={1520}
        height={507}
        preload
        fetchPriority="high"
        sizes="(min-width: 48rem) 760px, 340px"
        className="lp-rise h-auto w-[340px] max-w-full md:w-[760px]"
      />
      <p className="lp-rise mt-7.5 text-[0.9375rem] font-medium text-accent [animation-delay:80ms] md:mt-11 md:text-lg">
        Gimnasia artística en Fusagasugá
      </p>
      <h1
        id="titulo-principal"
        className="lp-cut-in mt-4 font-display text-[2.5rem] leading-none tracking-[-0.005em] uppercase italic [animation-delay:120ms] md:text-[4.25rem] md:leading-[0.98]"
      >
        Competencia{" "}
        <br />
        <span className="text-accent">
          con cuidado
          <span
            aria-hidden="true"
            className="lp-caret ml-1.5 inline-block h-[0.8em] w-1 bg-accent align-[-0.05em] md:ml-2.5 md:w-1.5"
          />
        </span>
      </h1>
      <p className="lp-rise mt-4.5 max-w-[330px] text-[0.9375rem] leading-[1.55] text-muted-foreground [animation-delay:200ms] md:mt-5.5 md:max-w-[560px] md:text-[1.0625rem]">
        Para niñas desde los 5 años, con entrenamiento competitivo de niveles 1
        a 5 y un equipo que las acompaña paso a paso.
      </p>
      <div className="lp-rise mt-8 flex w-full flex-col items-center gap-3 [animation-delay:280ms] md:mt-10 md:w-auto md:flex-row md:gap-3.5">
        <WhatsAppLink className="h-14.5 px-8 text-[1.0625rem] md:h-15 md:px-9 md:text-lg">
          Escríbenos por WhatsApp
        </WhatsAppLink>
        <Button
          type="button"
          variant="ghost"
          aria-pressed={paused}
          onClick={() => setPaused((value) => !value)}
          className="h-12.5 rounded-full border border-foreground/20 bg-foreground/5 px-6 text-[0.9375rem] backdrop-blur-md hover:bg-foreground/10 aria-pressed:border-accent motion-reduce:hidden md:h-15 md:px-6.5 md:text-base"
        >
          Pausar textos
        </Button>
      </div>
    </section>
  );
}
