"use client";

import { cn } from "cn";

import { listDivider } from "@/components/admin/athletes/styles";
import { stepNumber } from "@/components/payments/styles";
import { isAndroid, isAppleMobile, isInstalled } from "@/lib/notices/device";

/*
 * Steps of "Primer ingreso · movil · instalar iphone | android", also inside "Notificaciones",
 * and how to allow the notices after having said no.
 */

export type Platform = "iphone" | "android";

export const INSTALL_STEPS: Record<Platform, readonly string[]> = {
  iphone: [
    "Toca el botón Compartir en la barra de Safari.",
    "Elige Agregar a pantalla de inicio.",
    "Abre Latin Pro desde su icono.",
    "Activa las notificaciones cuando la app te lo pida.",
  ],
  // Android already takes them in the browser: the guide comes after turning them on.
  android: [
    "Abre el menú del navegador (los tres puntos).",
    "Toca Instalar aplicación o Agregar a inicio.",
    "Abre Latin Pro desde tu pantalla de inicio.",
  ],
};

/** The way depends on where she has the app open. */
function allowSteps(): readonly string[] {
  if (isAppleMobile()) {
    return ["Abre Ajustes en tu iPhone y entra a Notificaciones.", "Busca Latin Pro.", "Activa Permitir notificaciones."];
  }
  if (isAndroid() && isInstalled()) {
    return [
      "Mantén presionado el icono de Latin Pro y toca Información de la aplicación.",
      "Entra a Notificaciones.",
      "Activa las notificaciones.",
    ];
  }
  return [
    "Toca el icono que está junto a la dirección de la página.",
    "Entra a Permisos o Configuración del sitio.",
    "En Notificaciones, elige Permitir.",
  ];
}

function Steps({ steps, label }: { steps: readonly string[]; label: string }) {
  return (
    <ol aria-label={label} className="m-0 list-none p-0">
      {steps.map((step, index) => (
        <li key={step} className={cn("flex items-center gap-4 py-4", listDivider)}>
          <span aria-hidden="true" className={stepNumber}>
            {index + 1}
          </span>
          <span className="flex-1 text-[0.9375rem] leading-[1.5] font-medium">{step}</span>
        </li>
      ))}
    </ol>
  );
}

export const InstallSteps = ({ platform }: { platform: Platform }) => (
  <Steps steps={INSTALL_STEPS[platform]} label="Pasos para instalar la app" />
);

export const AllowSteps = () => <Steps steps={allowSteps()} label="Pasos para activar las notificaciones" />;
