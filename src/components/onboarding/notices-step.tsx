"use client";

import { cn } from "cn";
import { useRouter } from "next/navigation";
import { type ReactNode, useEffect, useRef, useState } from "react";

import { saveDeviceAction } from "@/app/notificaciones/actions";
import { Icon } from "@/components/app-shell/icons";
import { shellCyanText, shellGlass } from "@/components/app-shell/shell-styles";
import { AllowSteps, InstallSteps, type Platform } from "@/components/notices/guides";
import { usePushDevice } from "@/components/notices/use-push-device";
import { TURN_ON_ERROR, turnOnText, turnedOnText } from "@/components/notices/words";
import { type DeviceState, isAndroid, isInstalled, pushDevice } from "@/lib/notices/device";

import { card, fieldError, linkButton, pageLead, pageTitle, primaryButton, secondaryButton } from "./styles";

/*
 * "Primer ingreso · movil|tablet|escritorio · notificaciones permitidas | denegadas" and
 * "instalar iphone | android" (ADR-0010, ADR-0039). An iPhone takes notices only from the
 * installed app, so there the guide goes first; Android takes them from the browser too, so
 * there it goes after. It is optional: every screen has a way on.
 */

const HOME = "/deportista";

type Screen = "ask" | "on" | "denied" | "iphone" | "android" | "leaving" | "waiting";

/** What the device itself asks for, before she presses anything. */
const FIRST_SCREEN: Record<DeviceState, Screen> = {
  checking: "waiting",
  off: "ask",
  install: "iphone",
  // Nothing to ask her: already on, already refused, or not possible here.
  on: "leaving",
  denied: "leaving",
  unsupported: "leaving",
  unavailable: "leaving",
};

function Title({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLHeadingElement>(null);
  // Each screen takes the place of the one before: the reader starts at its title.
  useEffect(() => ref.current?.focus(), []);
  return (
    <h1 ref={ref} tabIndex={-1} className={cn(pageTitle, "outline-none")}>
      {children}
    </h1>
  );
}

const buttons = "mt-4 flex flex-col gap-3 md:flex-row md:justify-center";
const fullOnPhone = "w-full md:w-auto";

function Message({ title, lead, off = false, children }: { title: string; lead: string; off?: boolean; children: ReactNode }) {
  return (
    <section className={card}>
      <div className="flex flex-col items-center gap-3 text-center">
        <span
          className={cn(
            "relative flex size-22 items-center justify-center rounded-card bg-secondary/28",
            shellGlass,
            off ? "text-muted-foreground" : shellCyanText,
          )}
        >
          <Icon name="bell" className="size-10" />
        </span>
        <div>
          <Title>{title}</Title>
          <p className={pageLead}>{lead}</p>
        </div>
      </div>
      {children}
    </section>
  );
}

const INSTALL: Record<Platform, { title: string; lead: string }> = {
  iphone: { title: "Instala la app en tu iPhone", lead: "Así recibirás los avisos de clases y pagos." },
  android: { title: "Instala la app en tu Android", lead: "Así la abres desde su icono, sin buscarla en el navegador." },
};

function InstallGuide({ platform, onLeave }: { platform: Platform; onLeave: () => void }) {
  const { title, lead } = INSTALL[platform];
  return (
    <section className={card}>
      <Title>{title}</Title>
      <p className={cn(pageLead, "mb-2")}>{lead}</p>
      <InstallSteps platform={platform} />
      <div className={buttons}>
        <button type="button" onClick={onLeave} className={cn(primaryButton, fullOnPhone)}>
          Ya la instalé
        </button>
        <button type="button" onClick={onLeave} className={cn(secondaryButton, fullOnPhone)}>
          Omitir por ahora
        </button>
      </div>
    </section>
  );
}

export function NoticesStep({ userId }: { userId: string }) {
  const router = useRouter();
  const state = usePushDevice();
  /** Where her own presses took her; until then the device decides. */
  const [chosen, setChosen] = useState<Screen | null>(null);
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const [showSteps, setShowSteps] = useState(false);
  const screen = chosen ?? FIRST_SCREEN[state];

  useEffect(() => void pushDevice.check(userId), [userId]);
  useEffect(() => {
    if (screen === "leaving") router.replace(HOME);
  }, [screen, router]);

  const leave = () => setChosen("leaving");

  async function turnOn() {
    setPending(true);
    setFailed(false);
    // Kept while the browser asks: a device already on must not leave this screen.
    setChosen("ask");
    const result = await pushDevice.turnOn(userId, saveDeviceAction);
    setPending(false);
    if (result === "on") setChosen("on");
    if (result === "denied") setChosen("denied");
    if (result === "error") setFailed(true);
  }

  switch (screen) {
    case "waiting":
    case "leaving":
      return null;
    case "ask":
      return (
        <Message title="Recibe los avisos" lead={turnOnText("athlete")}>
          {failed ? (
            <p role="alert" className={cn(fieldError, "mt-3 text-center")}>
              {TURN_ON_ERROR}
            </p>
          ) : null}
          <div className={buttons}>
            <button type="button" disabled={pending} onClick={turnOn} className={cn(primaryButton, fullOnPhone)}>
              Activar notificaciones
            </button>
            <button type="button" disabled={pending} onClick={leave} className={cn(secondaryButton, fullOnPhone)}>
              Ahora no
            </button>
          </div>
        </Message>
      );
    case "on":
      return (
        <Message key="on" title="Notificaciones activadas" lead={turnedOnText("athlete")}>
          <div className={buttons}>
            <button
              type="button"
              onClick={() => (isAndroid() && !isInstalled() ? setChosen("android") : leave())}
              className={cn(primaryButton, fullOnPhone)}
            >
              Continuar
            </button>
          </div>
        </Message>
      );
    case "denied":
      return (
        <Message
          key="denied"
          off
          title="Notificaciones desactivadas"
          lead="Puedes activarlas más tarde desde los ajustes de tu teléfono."
        >
          {showSteps ? <AllowSteps /> : null}
          <div className="mt-4 flex flex-col items-center gap-stack">
            <button type="button" onClick={leave} className={cn(primaryButton, fullOnPhone)}>
              Continuar sin notificaciones
            </button>
            {showSteps ? null : (
              <button type="button" onClick={() => setShowSteps(true)} className={cn(linkButton, "rounded-inner p-2")}>
                Ver cómo activarlas
              </button>
            )}
          </div>
        </Message>
      );
    case "iphone":
    case "android":
      return <InstallGuide platform={screen} onLeave={leave} />;
  }
}
