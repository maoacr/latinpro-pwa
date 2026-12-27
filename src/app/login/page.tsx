import type { Metadata } from "next";

import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";

export const metadata: Metadata = {
  title: "Ingresar",
  robots: { index: false },
};

export default function LoginPage() {
  return (
    <>
      <SiteHeader />
      <main id="contenido" className="flex-1">
        <section className="mx-auto flex w-full max-w-5xl flex-col gap-4 px-4 py-16">
          <h1 className="font-heading text-3xl font-bold tracking-tight">
            Ingresar
          </h1>
          <p className="text-muted-foreground">
            El inicio de sesión estará disponible próximamente.
          </p>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
