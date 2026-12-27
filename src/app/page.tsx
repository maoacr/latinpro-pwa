import type { Metadata } from "next";

import { Hero } from "@/components/landing/hero";
import { QuickActionsBar } from "@/components/landing/quick-actions-bar";
import { Reveal } from "@/components/landing/reveal";
import { WhatsAppLink } from "@/components/landing/whatsapp-link";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { Badge } from "@/components/ui/badge";
import { academyJsonLd, serializeJsonLd } from "@/lib/structured-data";

export const metadata: Metadata = {
  alternates: {
    canonical: "/",
  },
};

const glassCard =
  "rounded-xl border border-foreground/12 bg-foreground/5 inset-shadow-2xs inset-shadow-foreground/15 backdrop-blur-xl md:rounded-2xl";

const sectionTitle =
  "font-display text-[2.375rem] leading-[1.02] uppercase italic md:text-[3.5rem] md:leading-none";

const milestones = [
  {
    year: "2017",
    tone: "text-accent",
    card: glassCard,
    text: "Nace Latin Pro en Fusagasugá, de la mano de José Luis Peñuela y su esposa, la profesora Milena.",
  },
  {
    year: "Hoy",
    tone: "text-foreground",
    card: glassCard,
    text: "Entrenamos suelo, barra, viga y salto, y competimos en torneos municipales, departamentales y nacionales.",
  },
  {
    year: "2027",
    tone: "text-award",
    card: `${glassCard} border-accent/30 bg-primary/15`,
    text: "La meta: el primer evento internacional de la academia, en Lima, Perú.",
  },
] as const;

const programs = [
  {
    chip: "Niveles 1 a 5",
    chipTone: "bg-accent/12 text-accent",
    title: "Competitivo",
    text: "Preparación para torneos con el reglamento USAG y una progresión clara de nivel.",
  },
  {
    chip: "Sin presión",
    chipTone: "bg-award/15 text-award",
    title: "Recreativo",
    text: "Movimiento, coordinación y confianza, al ritmo de cada niña.",
  },
  {
    chip: "Pedagogía UPN",
    chipTone: "bg-foreground/8 text-foreground/90",
    title: "Con respaldo",
    text: "Un enfoque pedagógico de la Universidad Pedagógica Nacional, con atención a cada deportista.",
  },
] as const;

export default function Home() {
  return (
    <div className="relative isolate flex flex-1 flex-col overflow-hidden bg-[radial-gradient(ellipse_at_80%_4%,var(--secondary)_0%,var(--background)_55%)] pb-24 md:bg-[radial-gradient(ellipse_at_80%_6%,var(--secondary)_0%,var(--background)_55%)] md:pb-0">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 overflow-hidden"
      >
        <div className="absolute top-[420px] -left-[140px] size-[340px] rounded-full bg-primary opacity-30 blur-[90px] md:top-[600px] md:size-[520px] md:blur-[120px]" />
        <div className="absolute top-[1000px] -right-[100px] size-[260px] rounded-full bg-secondary opacity-80 blur-[90px] md:top-[940px] md:-right-[80px] md:size-[460px] md:opacity-70" />
        <div className="absolute top-[1700px] -left-[80px] size-[300px] rounded-full bg-accent opacity-10 blur-[90px] md:left-[260px] md:top-[1800px] md:size-[380px]" />
        <div className="absolute top-[2200px] -right-[120px] size-[320px] rounded-full bg-primary opacity-15 blur-[100px] md:top-[2300px] md:right-auto md:-left-[160px] md:size-[560px]" />
        <div className="absolute top-[120px] right-[140px] hidden size-[300px] rounded-full bg-accent opacity-15 blur-[90px] md:block" />
      </div>

      <SiteHeader />

      <main id="contenido" className="flex-1">
        <Hero />

        <section
          id="historia"
          aria-labelledby="historia-titulo"
          className="mx-auto w-full max-w-[90rem] px-6 pt-18 text-center md:px-24 md:pt-24"
        >
          <Reveal>
            <h2 id="historia-titulo" className={sectionTitle}>
              Una academia hecha en familia
            </h2>
          </Reveal>
          <ol className="mt-7 grid gap-3.5 md:mt-14 md:grid-cols-3 md:gap-5">
            {milestones.map((item) => (
              <li key={item.year}>
                <Reveal className={`${item.card} h-full p-5.5 md:p-7.5`}>
                  <h3
                    className={`font-display text-[1.875rem] leading-none italic md:text-[2.5rem] ${item.tone}`}
                  >
                    {item.year}
                  </h3>
                  <p className="mt-2.5 text-base leading-[1.55] text-foreground/80 md:mt-4.5 md:text-[1.0625rem] md:leading-relaxed">
                    {item.text}
                  </p>
                </Reveal>
              </li>
            ))}
          </ol>
        </section>

        <section
          id="programas"
          aria-labelledby="programas-titulo"
          className="mx-auto w-full max-w-[90rem] px-6 pt-18 text-center md:px-24 md:pt-40"
        >
          <Reveal>
            <h2 id="programas-titulo" className={sectionTitle}>
              Dos formas de entrenar
            </h2>
            <p className="mx-auto mt-4 max-w-[330px] text-base leading-[1.55] text-foreground/80 md:mt-4.5 md:max-w-[640px] md:text-lg md:leading-relaxed">
              Cada niña avanza a su ritmo, con el objetivo que elijas: competir o
              disfrutar del movimiento.
            </p>
          </Reveal>
          <ul className="mt-7 grid gap-3.5 md:mt-12 md:grid-cols-3 md:gap-5">
            {programs.map((program) => (
              <li key={program.title}>
                <Reveal
                  className={`${glassCard} flex h-full flex-col items-center p-6 md:min-h-[280px] md:p-8`}
                >
                  <Badge
                    variant="muted"
                    className={`${program.chipTone} md:text-sm`}
                  >
                    {program.chip}
                  </Badge>
                  <h3 className="mt-3.5 mb-2 font-display text-[1.625rem] leading-[1.1] uppercase italic md:mt-auto md:mb-2.5 md:pt-6 md:text-[1.875rem]">
                    {program.title}
                  </h3>
                  <p className="text-[0.9375rem] leading-relaxed text-foreground/80 md:text-base">
                    {program.text}
                  </p>
                </Reveal>
              </li>
            ))}
          </ul>
        </section>

        <section
          id="familias"
          aria-labelledby="familias-titulo"
          className="mx-auto w-full max-w-[90rem] px-4 pt-18 md:flex md:min-h-[480px] md:items-center md:px-24 md:pt-24 md:pb-24"
        >
          <Reveal className="w-full rounded-2xl border border-foreground/15 bg-secondary/30 px-6 py-7.5 text-center shadow-[0_30px_60px_-30px] inset-shadow-2xs shadow-background inset-shadow-foreground/15 backdrop-blur-2xl backdrop-saturate-150 md:flex md:flex-col md:items-center md:rounded-3xl md:px-16 md:py-14">
            <h2
              id="familias-titulo"
              className="font-display text-[2.125rem] leading-[1.05] uppercase italic md:text-5xl"
            >
              Tu hija puede empezar desde los 5 o 6 años
            </h2>
            <p className="mx-auto mt-4 text-base leading-relaxed text-foreground/80 md:mt-5 md:max-w-[680px] md:text-lg">
              Cuéntanos su edad y qué la motiva. Te orientamos sobre el nivel
              adecuado y te contamos cómo es la primera clase.
            </p>
            <WhatsAppLink className="mt-6 flex h-14 w-full text-base md:mt-8 md:inline-flex md:h-15 md:w-auto md:px-8.5 md:text-lg">
              Escribir por WhatsApp
            </WhatsAppLink>
          </Reveal>
        </section>
      </main>

      <SiteFooter />
      <QuickActionsBar />

      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(academyJsonLd()) }}
      />
    </div>
  );
}
