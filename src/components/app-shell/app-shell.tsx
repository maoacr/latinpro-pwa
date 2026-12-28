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
import { BottomNav, ShellTitle, SideNav } from "./shell-nav";
import { shellAvatar, shellBackground, shellCard, shellGlass } from "./shell-styles";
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

async function HeaderUserMenu({ role }: { role: AppRole }) {
  const account = await requireAccount(role);
  return (
    <UserMenu name={fullName(account)} username={account.username} logoutAction={logout} />
  );
}

/** Placeholder with the size of the avatar button while the account streams in. */
function AvatarPlaceholder() {
  return <span aria-hidden="true" className={cn(shellAvatar, "size-10 md:size-11")} />;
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
 * Authenticated structure of the "Estructura movil/tablet/escritorio" artboards:
 *
 * - móvil (< md): header (title + "Menú de usuario"), content, floating bottom bar;
 * - tablet (md): 88 px glass rail with the icon, icon-only navigation and avatar;
 * - escritorio (xl): 264 px sidebar with the logo, labeled navigation and the
 *   account card ("Rol: …").
 *
 * The content area renders only `children` (each home is built in a later task).
 */
export function AppShell({ role, children }: { role: AppRole; children: React.ReactNode }) {
  return (
    <div className={cn("relative isolate flex min-h-dvh flex-1", shellBackground)}>
      <aside
        aria-label="Navegación lateral"
        className={cn(
          "sticky top-0 hidden h-dvh w-22 shrink-0 flex-col gap-6 border-y-0 border-l-0 bg-secondary/28 px-4 py-6 md:flex xl:w-66",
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
        <SideNav role={role} />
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
