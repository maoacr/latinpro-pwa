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

import { Icon } from "./icons";
import { ROLE_LABEL } from "./nav-config";
import { BottomNav, RailNav, ShellTitle } from "./shell-nav";
import {
  shellAvatar,
  shellBackground,
  shellCard,
  shellGlass,
  shellTriggerAvatar,
} from "./shell-styles";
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

function AccountCardBody({ name, role }: { name?: string; role: AppRole }) {
  return (
    <div className={cn("flex items-center gap-3 rounded-[1rem] p-3", shellCard)}>
      <span aria-hidden="true" className={cn(shellAvatar, "size-10")}>
        <Icon name="user" className="size-5" />
      </span>
      <div className="min-w-0">
        <p className="m-0 truncate text-sm leading-[normal] font-semibold">{name ?? "\u00a0"}</p>
        <p className="m-0 mt-0.5 text-xs leading-[normal] font-medium text-muted-foreground">
          Rol: {ROLE_LABEL[role]}
        </p>
      </div>
    </div>
  );
}

async function SidebarAccount({ role }: { role: AppRole }) {
  const account = await requireAccount(role);
  return <AccountCardBody name={fullName(account)} role={role} />;
}

/**
 * Coach and athlete structure (S5). Mobile is the "Estructura movil …" layout (header
 * with title + "Menú de usuario", content, floating bottom bar). Tablet (md) and
 * desktop (xl) follow the "Entrenador/Deportista · tablet|escritorio · inicio"
 * artboards: a 104 px / 272 px glass side rail (radius 28 px on the right, padding
 * 24 × 12 px, 40 px icon, labeled items with the current one as a blue pill), and a
 * content column (padding 24 px / 32 px, gap 24 px) with the 40 px avatar aligned to
 * the right above the 36 px title. No account card: the account lives in the menu.
 */
function RailShell({
  role,
  children,
}: {
  role: Exclude<AppRole, "admin">;
  children: React.ReactNode;
}) {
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

      <BottomNav role={role} />
    </div>
  );
}

/**
 * Authenticated structure. Coach and athlete use {@link RailShell} (S5). Admin keeps
 * its structure (ADR-0036): header (title + "Menú de usuario"), content, and
 *
 * - móvil (< md): floating bottom bar ("Estructura movil admin");
 * - tablet (md) and escritorio (xl): one sidebar in two states, compact 104 px and
 *   expanded 272 px (padding 24 × 12 px), with the navigation of the
 *   "Admin · tablet|escritorio · *" artboards: all ten items with icon and label in
 *   both states ({@link RailNav}). The icon and the avatar (tablet) or the logo and
 *   the account card "Rol: …" (desktop) of "Estructura tablet|escritorio admin" stay.
 *
 * The content area renders only `children` (each home is built in a later task).
 */
export function AppShell({ role, children }: { role: AppRole; children: React.ReactNode }) {
  if (role !== "admin") return <RailShell role={role}>{children}</RailShell>;
  return (
    <div className={cn("relative isolate flex min-h-dvh flex-1", shellBackground)}>
      <aside
        aria-label="Navegación lateral"
        className={cn(
          "sticky top-0 hidden h-dvh w-26 shrink-0 flex-col gap-6 border-y-0 border-l-0 bg-secondary/28 px-3 py-6 md:flex xl:w-68",
          shellGlass,
        )}
      >
        <Image
          src="/brand/latinpro-icon.webp"
          alt={siteName}
          width={192}
          height={192}
          className="mx-auto block size-11 xl:hidden"
        />
        <Image
          src="/brand/latinpro-logo.webp"
          alt={siteName}
          width={1520}
          height={507}
          sizes="190px"
          className="hidden h-auto w-[190px] xl:block"
        />
        <RailNav role={role} />
        <div className="mt-auto">
          <span aria-hidden="true" className={cn(shellAvatar, "mx-auto size-10 xl:hidden")}>
            <Icon name="user" className="size-5" />
          </span>
          <div className="hidden xl:block">
            <Suspense fallback={<AccountCardBody role={role} />}>
              <SidebarAccount role={role} />
            </Suspense>
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-18 shrink-0 items-center justify-between gap-6 px-5 md:h-20 md:px-8">
          <ShellTitle role={role} />
          <Suspense fallback={<AvatarPlaceholder />}>
            <HeaderUserMenu role={role} />
          </Suspense>
        </header>
        <main
          id="contenido"
          className="flex flex-1 flex-col gap-4 px-5 pt-2 pb-30 md:gap-5 md:px-8 md:pb-8"
        >
          {children}
        </main>
      </div>

      <BottomNav role={role} />
    </div>
  );
}
