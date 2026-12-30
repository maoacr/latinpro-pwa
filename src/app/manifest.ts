import type { MetadataRoute } from "next";

import { LOGIN_PATH } from "@/lib/auth/roles";
import { siteDescription, siteName } from "@/lib/site";

/** The --background of globals.css: a manifest cannot read the theme. */
const BACKGROUND = "#05070D";

/**
 * Lets the app be installed (ADR-0010). It opens on the login, which takes who is signed in
 * to her own "Inicio", and not on the public page.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: siteName,
    short_name: siteName,
    description: siteDescription,
    lang: "es-CO",
    start_url: LOGIN_PATH,
    scope: "/",
    display: "standalone",
    background_color: BACKGROUND,
    theme_color: BACKGROUND,
    icons: [
      { src: "/brand/app-icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/brand/app-icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/brand/app-icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
