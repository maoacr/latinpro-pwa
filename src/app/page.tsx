import type { Metadata } from "next";
import Link from "next/link";

import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = {
  alternates: {
    canonical: "/",
  },
};

export default function Home() {
  return (
    <>
      <SiteHeader />
      <main id="contenido" className="flex-1">
        <section
          aria-labelledby="titulo-principal"
          className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-16"
        >
          <h1
            id="titulo-principal"
            className="font-heading text-4xl font-bold tracking-tight"
          >
            Bienvenido a LatinPro
          </h1>
          <p className="max-w-prose text-lg text-muted-foreground">
            Estamos preparando nuestra nueva página. El diseño definitivo está
            en camino desde Claude Design.
          </p>
          <p>
            <Button asChild variant="outline" size="lg">
              <Link href="/login">Ingresar a mi cuenta</Link>
            </Button>
          </p>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
