import { cn } from "cn";
import Image from "next/image";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { logout } from "@/app/login/actions";
import { getCurrentAccount } from "@/lib/auth/current-account";
import {
  type AppRole,
  LOGIN_PATH,
  SESSION_EXPIRED_PATH,
  homeForRole,
} from "@/lib/auth/roles";
import { siteName } from "@/lib/site";

import { BottomNav, RailNav, ShellTitle } from "./shell-nav";
import { shellBackground, shellGlass, shellTriggerAvatar } from "./shell-styles";
import { UserMenu } from "./user-menu";

/**
 * Reads the signed-in account and checks it belongs to this area. The proxy already
 * redirects; this is the server-side check close to the data (defense in depth).
 */
async function requireAccount(role: AppRole) {
  const account = await getCurrentAccount();
  if (!account) redirect(SESSION_EXPIRED_PATH);
  if (account.status !== "active") redirect(LOGIN_PATH);
  if (account.role !== role) redirect(homeForRole(account.role));
  return account;
}

function fullName(account: { first_name: string; first_surname: string }) {
  return `${account.first_name} ${account.first_surname}`;
}

type TriggerVariant = keyof typeof shellTriggerAvatar;

async function HeaderUserMenu({
  role,
  trigger = "default",
}: {
  role: AppRole;
  trigger?: TriggerVariant;
}) {
  const account = await requireAccount(role);
  return (
    <UserMenu
      name={fullName(account)}
      username={account.username}
      logoutAction={logout}
      trigger={trigger}
    />
  );
}

/** Placeholder with the size of the avatar button while the account streams in. */
function AvatarPlaceholder({ trigger = "default" }: { trigger?: TriggerVariant }) {
  return <span aria-hidden="true" className={shellTriggerAvatar[trigger]} />;
}

/**
 * Authenticated structure, one layout for every role (owner decision L53, ADR-0036).
 * Tablet (md) and desktop (xl) follow the "Admin | Entrenador | Deportista ·
 * tablet|escritorio · *" artboards: a 104 px / 272 px glass side rail (radius 28 px on
 * the right, padding 24 × 12 px, 40 px icon logo, every item labeled with the current
 * one as a blue pill), and a content column (padding 24 px / 32 px, gap 24 px) with the
 * 40 px avatar aligned to the right above the 36 px title. No account card: the account
 * lives in the menu.
 *
 * Mobile (< md):
 * - admin: the "Admin · movil · *" artboards: header with the 36 px icon logo on the
 *   left and the 40 px avatar on the right (padding 16 px), the 28 px title 24 px below,
 *   the content (bottom padding 112 px) and the inset bottom bar;
 * - coach and athlete: the "Estructura movil …" layout (header with title + "Menú de
 *   usuario", content, floating bottom bar).
 *
 * The content area renders only `children` (each home is built in a later task).
 */
export function AppShell({ role, children }: { role: AppRole; children: React.ReactNode }) {
  return (
    <div className={cn("relative isolate flex min-h-dvh flex-1", shellBackground)}>
      <aside
        aria-label="Navegación lateral"
        className={cn(
          "sticky top-0 hidden h-dvh w-26 shrink-0 flex-col gap-6 rounded-r-[1.75rem] bg-secondary/28 px-3 py-6 md:flex xl:w-68",
          shellGlass,
        )}
      >
        <Image
          src="/brand/latinpro-icon.webp"
          alt={siteName}
          width={192}
          height={192}
          className="mx-auto block size-10 xl:mx-0"
        />
        <RailNav role={role} />
      </aside>

      {role === "admin" ? (
        <div className="flex min-w-0 flex-1 flex-col gap-6 px-4 pt-4 pb-28 md:p-6 xl:p-8">
          <header className="flex shrink-0 flex-col gap-6">
            <div className="flex items-center justify-between md:justify-end">
              <Image
                src="/brand/latinpro-icon.webp"
                alt={siteName}
                width={192}
                height={192}
                className="block size-9 md:hidden"
              />
              <Suspense fallback={<AvatarPlaceholder trigger="board" />}>
                <HeaderUserMenu role={role} trigger="board" />
              </Suspense>
            </div>
            <ShellTitle role={role} variant="board" />
          </header>
          <main id="contenido" className="flex flex-1 flex-col gap-4">
            {children}
          </main>
        </div>
      ) : (
        <div className="flex min-w-0 flex-1 flex-col md:gap-6 md:p-6 xl:p-8">
          <header className="flex h-18 shrink-0 items-center justify-between gap-6 px-5 md:h-auto md:flex-col-reverse md:items-stretch md:px-0">
            <ShellTitle role={role} variant="rail" />
            <div className="flex justify-end">
              <Suspense fallback={<AvatarPlaceholder trigger="rail" />}>
                <HeaderUserMenu role={role} trigger="rail" />
              </Suspense>
            </div>
          </header>
          <main
            id="contenido"
            className="flex flex-1 flex-col gap-4 px-5 pt-2 pb-30 md:px-0 md:pt-0 md:pb-0"
          >
            {children}
          </main>
        </div>
      )}

      <BottomNav role={role} />
    </div>
  );
}
