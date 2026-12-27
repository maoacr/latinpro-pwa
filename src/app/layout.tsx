import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";

import { siteName, siteUrl } from "@/lib/site";

import "./globals.css";

const geistSans = Geist({
  variable: "--font-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: `${siteName} — Academia deportiva`,
    template: `%s | ${siteName}`,
  },
  description:
    "LatinPro es una academia deportiva en Colombia. Conoce nuestras disciplinas, horarios y planes.",
  applicationName: siteName,
  openGraph: {
    type: "website",
    locale: "es_CO",
    siteName,
  },
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="es-CO"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col">
        <a
          href="#contenido"
          className="sr-only rounded-md bg-background px-4 py-2 text-foreground focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:ring-3 focus:ring-ring/50"
        >
          Saltar al contenido
        </a>
        {children}
      </body>
    </html>
  );
}
