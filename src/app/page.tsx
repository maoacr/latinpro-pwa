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
    text: "Latin Pro nace en Fusagasugá, de la mano de Milena Díaz Rodríguez y José Luis Peñuela, junto a su familia, sus hijos Dálida Isabella y Jossimar.",
  },
  {
    year: "Hoy",
    tone: "text-award",
    text: "Promovemos el deporte a través de una formación integral, física, técnica y psicológica, preparando a nuestros deportistas para afrontar nuevos retos y alcanzar una proyección deportiva en escenarios municipales, departamentales, nacionales e internacionales.",
  },
] as const;

const programs = [
  {
    chip: "Desde edades tempranas",
    chipTone: "bg-award/15 text-award",
    title: "Polimotor",
    text: "A través de experiencias gimnásticas y actividades motrices, los niños desde edades tempranas desarrollan su coordinación, equilibrio, agilidad y control corporal, fortaleciendo las bases necesarias para su crecimiento y aprendizaje deportivo.",
  },
  {
    chip: "Competencia individual",
    chipTone: "bg-accent/12 text-accent",
    title: "Gimnasia artística",
    text: "Una oportunidad para conocer el mundo de la competencia individual, desarrollando habilidades y destrezas en los cuatro aparatos: viga, suelo, barras asimétricas y salto. Aquí cada deportista aprende a superar retos, fortalecer sus capacidades y proyectarse deportivamente.",
  },
  {
    chip: "Deporte en equipo",
    chipTone: "bg-foreground/8 text-foreground/90",
    title: "Porrismo",
    text: "Una experiencia deportiva grupal que integra la acrobacia, la gimnasia y el baile. Los niños aprenden a trabajar en equipo, desarrollar sus habilidades, confiar en sus compañeros y compartir objetivos a través de la práctica deportiva.",
  },
] as const;

const achievements = [
  "Somos una de las primeras academias dedicadas a la formación y promoción de la gimnasia artística femenina en el municipio, consolidando un proceso deportivo orientado al desarrollo técnico, físico y competitivo de nuestras deportistas.",
  "Durante los últimos cinco años hemos alcanzado importantes resultados en competencias departamentales y nacionales, destacándonos por nuestra participación constante y por la obtención de reconocimientos individuales y colectivos.",
  "Contamos con deportistas medallistas en los niveles 1, 2, 3 y 4, quienes han obtenido preseas de oro, plata y bronce en diferentes modalidades de competencia. Asimismo, nuestro club ha conseguido de manera consecutiva reconocimientos y trofeos por equipos, alcanzando primeros y segundos lugares en diferentes encuentros deportivos.",
] as const;

const purpose = [
  {
    title: "Misión",
    tone: "text-accent",
    text: "Formar deportistas y personas integrales a través de la gimnasia artística y el porrismo, promoviendo el desarrollo de habilidades motrices, capacidades físicas y valores como la disciplina, el respeto, la responsabilidad y la perseverancia, mediante procesos de formación deportiva y competitiva.",
  },
  {
    title: "Visión",
    tone: "text-award",
    text: "Consolidarnos como un club deportivo referente a nivel regional y nacional por la calidad de nuestros procesos de formación, nuestros resultados competitivos y la proyección de deportistas con alto nivel técnico, humano y deportivo.",
  },
] as const;

const cardText =
  "text-base leading-[1.55] text-foreground/80 md:text-[1.0625rem] md:leading-relaxed";

export default function Home() {
  return (
    <div className="relative isolate flex flex-1 flex-col overflow-hidden bg-[radial-gradient(ellipse_at_80%_4%,var(--secondary)_0%,var(--background)_55%)] pb-24 md:bg-[radial-gradient(ellipse_at_80%_6%,var(--secondary)_0%,var(--background)_55%)] md:pb-0">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 overflow-hidden"
      >
        <div className="absolute top-[420px] -left-[140px] size-[340px] rounded-full bg-primary opacity-30 blur-[90px] md:top-[600px] md:size-[520px] md:blur-[120px]" />
        <div className="absolute top-[1000px] -right-[100px] size-[260px] rounded-full bg-secondary opacity-80 blur-[90px] md:top-[940px] md:-right-[80px] md:size-[460px] md:opacity-70" />
        {/* Below the first screens, blobs sit at percentages of the page height so the glow follows the page however long the copy gets. */}
        <div className="absolute top-[28%] -left-[80px] size-[300px] rounded-full bg-accent opacity-10 blur-[90px] md:left-[260px] md:size-[380px]" />
        <div className="absolute top-[38%] -right-[120px] size-[320px] rounded-full bg-primary opacity-25 blur-[100px] md:size-[560px]" />
        <div className="absolute top-[50%] -left-[120px] size-[300px] rounded-full bg-secondary opacity-80 blur-[90px] md:size-[500px] md:opacity-70" />
        <div className="absolute top-[62%] -right-[100px] size-[280px] rounded-full bg-accent opacity-15 blur-[90px] md:right-[180px] md:size-[400px]" />
        <div className="absolute top-[72%] -left-[140px] size-[340px] rounded-full bg-primary opacity-30 blur-[100px] md:size-[560px] md:blur-[120px]" />
        <div className="absolute top-[84%] -right-[120px] size-[300px] rounded-full bg-secondary opacity-80 blur-[90px] md:size-[480px] md:opacity-70" />
        <div className="absolute top-[120px] right-[140px] hidden size-[300px] rounded-full bg-accent opacity-15 blur-[90px] md:block" />
      </div>

      <SiteHeader />

      <main id="contenido" className="flex-1">
        <Hero />

        <section
          id="programas"
          aria-labelledby="programas-titulo"
          className="mx-auto w-full max-w-[90rem] px-6 pt-18 text-center md:px-24 md:pt-24"
        >
          <Reveal>
            <h2 id="programas-titulo" className={sectionTitle}>
              Nuestros programas
            </h2>
            <p className="mx-auto mt-4 max-w-[330px] text-base leading-[1.55] text-foreground/80 md:mt-4.5 md:max-w-[760px] md:text-lg md:leading-relaxed">
              Ofrecemos formación recreativa y competitiva, enfocada en el
              desarrollo motor desde edades tempranas. Potenciamos las
              habilidades, fortalecemos las capacidades físicas y descubrimos
              talentos, brindando oportunidades de crecimiento y proyección
              deportiva hacia la competencia.
            </p>
          </Reveal>
          <ul className="mt-7 grid gap-3.5 md:mt-12 md:grid-cols-3 md:gap-5">
            {programs.map((program) => (
              <li key={program.title}>
                <Reveal
                  className={`${glassCard} flex h-full flex-col items-center p-6 md:p-8`}
                >
                  <Badge
                    variant="muted"
                    className={`${program.chipTone} md:text-sm`}
                  >
                    {program.chip}
                  </Badge>
                  <h3 className="mt-3.5 mb-2 font-display text-[1.625rem] leading-[1.1] uppercase italic md:mt-5 md:mb-2.5 md:text-[1.875rem]">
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
          id="historia"
          aria-labelledby="historia-titulo"
          className="mx-auto w-full max-w-[90rem] px-6 pt-18 text-center md:px-24 md:pt-40"
        >
          <Reveal>
            <h2 id="historia-titulo" className={sectionTitle}>
              Una academia que trasciende generaciones y construye historia
            </h2>
          </Reveal>
          <ol className="mt-7 grid gap-3.5 md:mt-14 md:grid-cols-2 md:gap-5">
            {milestones.map((item) => (
              <li key={item.year}>
                <Reveal className={`${glassCard} h-full p-5.5 md:p-7.5`}>
                  <h3
                    className={`font-display text-[1.875rem] leading-none italic md:text-[2.5rem] ${item.tone}`}
                  >
                    {item.year}
                  </h3>
                  <p className={`mt-2.5 md:mt-4.5 ${cardText}`}>{item.text}</p>
                </Reveal>
              </li>
            ))}
          </ol>
        </section>

        <section
          aria-labelledby="trayectoria-titulo"
          className="mx-auto w-full max-w-[90rem] px-6 pt-18 text-center md:px-24 md:pt-24"
        >
          <Reveal>
            <h2 id="trayectoria-titulo" className={sectionTitle}>
              Trayectoria deportiva y competitiva
            </h2>
          </Reveal>
          <ul className="mt-7 grid gap-3.5 md:mt-14 md:grid-cols-3 md:gap-5">
            {achievements.map((text) => (
              <li key={text}>
                <Reveal className={`${glassCard} h-full p-5.5 md:p-7.5`}>
                  <p className={cardText}>{text}</p>
                </Reveal>
              </li>
            ))}
          </ul>
        </section>

        <section
          aria-labelledby="proposito-titulo"
          className="mx-auto w-full max-w-[90rem] px-6 pt-18 text-center md:px-24 md:pt-24"
        >
          <Reveal>
            <h2 id="proposito-titulo" className={sectionTitle}>
              Misión y visión
            </h2>
          </Reveal>
          <ul className="mt-7 grid gap-3.5 md:mt-14 md:grid-cols-2 md:gap-5">
            {purpose.map((item) => (
              <li key={item.title}>
                <Reveal
                  className={`${glassCard} h-full border-accent/30 bg-primary/15 p-5.5 md:p-7.5`}
                >
                  <h3
                    className={`font-display text-[1.875rem] leading-none uppercase italic md:text-[2.5rem] ${item.tone}`}
                  >
                    {item.title}
                  </h3>
                  <p className={`mt-2.5 md:mt-4.5 ${cardText}`}>{item.text}</p>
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
              Más que un deporte, una oportunidad para crecer
            </h2>
            <p className="mx-auto mt-4 text-base leading-relaxed text-foreground/80 md:mt-5 md:max-w-[680px] md:text-lg">
              En Latin Pro transformamos el tiempo libre en experiencias de
              aprendizaje, movimiento y formación. Acompañamos a cada niño a
              descubrir sus habilidades, superar sus propios límites y construir
              su camino deportivo y personal.
            </p>
            <p className="mt-4 font-display text-2xl uppercase italic text-accent md:mt-5 md:text-3xl">
              ¡Cada uno tiene un propósito!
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
