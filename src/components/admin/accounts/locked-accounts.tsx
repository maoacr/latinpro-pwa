import { cn } from "cn";
import Link from "@/components/navigation/app-link";

import { adminFocus, listDivider, pageSubtitle, rowMeta, rowName, sectionCard, warningNote } from "@/components/admin/athletes/styles";
import { shellCyanText } from "@/components/app-shell/shell-styles";
import { adminPath } from "@/lib/admins/paths";
import { athleteProfilePath } from "@/lib/athletes/filters";
import { type LockedAccounts, NETWORK_TEXT, type UnlockResult, failuresText, networksText, openTime } from "@/lib/auth/account-lock";
import type { AppRole } from "@/lib/auth/roles";
import { coachPath } from "@/lib/coaches/schema";

import { UnlockButton } from "./account-lock";

/*
 * "Cuentas bloqueadas" ("Admin · movil|tablet|escritorio · desbloquear cuenta", ADR-0036, L97).
 * The artboard is under "Deportistas"; it is behind "Configuración" because it holds the accounts
 * of the three roles. Each name opens the page of the person.
 */

export const LOCKED_SUBTITLE = "Cuentas bloqueadas por intentos fallidos.";
export const NONE_LOCKED = "No hay cuentas bloqueadas.";
export const NONE_TEXT = "Una cuenta se bloquea unos minutos cuando la contraseña falla varias veces seguidas, y se abre sola.";

const ROLE_LABEL: Record<AppRole, string> = { athlete: "Deportista", coach: "Entrenador", admin: "Admin" };
const PERSON_PATH: Record<AppRole, (id: string) => string> = {
  athlete: (id) => athleteProfilePath(id),
  coach: coachPath,
  admin: adminPath,
};

export function LockedAccountList({
  locked,
  unlockAction,
}: {
  locked: LockedAccounts;
  unlockAction: (id: string) => Promise<UnlockResult>;
}) {
  const networks = networksText(locked.networks);
  return (
    <div className="flex flex-col gap-section">
      <p className={cn(pageSubtitle, "mt-0")}>{LOCKED_SUBTITLE}</p>
      <section className={sectionCard} aria-label="Cuentas bloqueadas">
        {locked.accounts.length ? (
          <ul className="m-0 list-none p-0">
            {locked.accounts.map(({ id, role, name, failures, until }) => (
              <li key={id} className={cn("flex items-center justify-between gap-3 py-row first:pt-0 last:pb-0", listDivider)}>
                <div className="flex min-w-0 flex-col gap-0.5">
                  <Link
                    href={PERSON_PATH[role](id)}
                    className={cn(rowName, "rounded-inner break-words text-foreground underline underline-offset-4", adminFocus)}
                  >
                    {name}
                  </Link>
                  <span className={rowMeta}>
                    {`${ROLE_LABEL[role]} · ${failuresText(failures)} · Bloqueada hasta las ${openTime(until)}`}
                  </span>
                </div>
                <UnlockButton
                  name={name}
                  action={unlockAction.bind(null, id)}
                  className={cn(
                    "hit-44 min-h-6 shrink-0 cursor-pointer border-0 bg-transparent p-0 type-body font-semibold",
                    shellCyanText,
                    adminFocus,
                  )}
                />
              </li>
            ))}
          </ul>
        ) : (
          <div className="flex flex-col gap-1 text-center">
            <p className={rowName}>{NONE_LOCKED}</p>
            <p className={rowMeta}>{NONE_TEXT}</p>
          </div>
        )}
      </section>
      {networks ? (
        <section aria-label="Redes bloqueadas" className={warningNote}>
          <p className="m-0 font-bold">{networks}</p>
          <p className="m-0">{NETWORK_TEXT}</p>
        </section>
      ) : null}
    </div>
  );
}
