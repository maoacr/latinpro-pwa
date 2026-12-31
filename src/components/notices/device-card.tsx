"use client";

import { type ReactNode, useId, useState } from "react";
import { toast } from "sonner";

import { removeDeviceAction, saveDeviceAction } from "@/app/notificaciones/actions";
import { linkButton } from "@/components/onboarding/styles";
import { rowMeta, sectionCard, sectionTitle } from "@/components/payments/styles";
import { Switch } from "@/components/ui/switch";
import type { AppRole } from "@/lib/auth/roles";
import { pushDevice } from "@/lib/notices/device";

import { AllowSteps, InstallSteps } from "./guides";
import { usePushDevice } from "./use-push-device";
import { TURN_OFF_ERROR, TURN_ON_ERROR, turnOnText, turnedOnText } from "./words";

/*
 * "Notificaciones" of the "mi cuenta" artboards: turns the notices of this phone on and off.
 * Where the browser does not let her, it says what is missing and how to do it.
 */

const LABEL = "Notificaciones en este dispositivo";

function Help({ text, action, children }: { text: string; action: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <section className={sectionCard} aria-label={LABEL}>
      <div>
        <p className={sectionTitle}>{LABEL}</p>
        <p className={rowMeta}>{text}</p>
      </div>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
        className={`${linkButton} self-start rounded-lg py-1`}
      >
        {open ? "Ocultar los pasos" : action}
      </button>
      <div id={id} hidden={!open}>
        {open ? children : null}
      </div>
    </section>
  );
}

function DeviceSwitch({ on, busy, role, userId }: { on: boolean; busy: boolean; role: AppRole; userId: string }) {
  const id = useId();
  const [pending, setPending] = useState(false);

  async function change(next: boolean) {
    setPending(true);
    if (!next) {
      if (!(await pushDevice.turnOff(removeDeviceAction))) toast.error(TURN_OFF_ERROR);
    } else if ((await pushDevice.turnOn(userId, saveDeviceAction)) === "error") {
      toast.error(TURN_ON_ERROR);
    }
    setPending(false);
  }

  return (
    <section className={sectionCard} aria-label={LABEL}>
      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0">
          <label htmlFor={id} className={sectionTitle}>
            {LABEL}
          </label>
          <p id={`${id}-hint`} className={rowMeta}>
            {on ? turnedOnText(role) : turnOnText(role)}
          </p>
        </div>
        <Switch
          id={id}
          checked={on}
          disabled={busy || pending}
          onCheckedChange={change}
          aria-describedby={`${id}-hint`}
        />
      </div>
    </section>
  );
}

export function DeviceCard({ role, userId }: { role: AppRole; userId: string }) {
  const state = usePushDevice();
  switch (state) {
    case "unavailable":
      return null;
    case "unsupported":
      return (
        <section className={sectionCard} aria-label={LABEL}>
          <div>
            <p className={sectionTitle}>{LABEL}</p>
            <p className={rowMeta}>Este navegador no puede recibirlas. Las encuentras aquí cada vez que abras la app.</p>
          </div>
        </section>
      );
    case "install":
      return (
        <Help text="En iPhone y iPad llegan solo si instalas la app." action="Ver cómo instalarla">
          <InstallSteps platform="iphone" />
        </Help>
      );
    case "denied":
      return (
        <Help text="Están bloqueadas para Latin Pro en este dispositivo." action="Ver cómo activarlas">
          <AllowSteps />
        </Help>
      );
    default:
      return <DeviceSwitch on={state === "on"} busy={state === "checking"} role={role} userId={userId} />;
  }
}
