import type { Metadata, Viewport } from "next";
import { Archivo_Black, Inter } from "next/font/google";

import { siteDescription, siteName, siteUrl } from "@/lib/site";

import "./globals.css";

/* Display font: Archivo Black, used italic for headlines and figures (ADR-0031). */
const archivoBlack = Archivo_Black({
  variable: "--font-archivo-black",
  weight: "400",
  subsets: ["latin"],
  display: "swap",
});

/* Text font: Inter 400 / 500 / 600 / 700. */
const inter = Inter({
  variable: "--font-inter",
  weight: ["400", "500", "600", "700"],
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: `${siteName} — Gimnasia artística en Fusagasugá`,
    template: `%s | ${siteName}`,
  },
  description: siteDescription,
  applicationName: siteName,
  appleWebApp: { capable: true, title: siteName, statusBarStyle: "black" },
  openGraph: {
    type: "website",
    locale: "es_CO",
    siteName,
  },
};

export const viewport: Viewport = {
  themeColor: "#05070D",
  colorScheme: "dark",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="es-CO"
      className={`dark ${inter.variable} ${archivoBlack.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col">
        <a
          href="#contenido"
          className="sr-only rounded-md bg-background px-4 py-2 font-semibold text-foreground focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:outline-2 focus:outline-solid focus:outline-offset-3 focus:outline-ring"
        >
          Saltar al contenido
        </a>
        {children}
      </body>
    </html>
  );
}
