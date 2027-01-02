import { cn } from "cn";
import Image from "next/image";
import { redirect } from "next/navigation";
import { Suspense, cache } from "react";

import { logout } from "@/app/login/actions";
import { markNoticesReadAction } from "@/app/notificaciones/actions";
import { NoticeBell } from "@/components/notices/notice-bell";
import { NoticeMessage } from "@/components/notices/notice-message";
import { PushSync } from "@/components/notices/push-sync";
import { ConnectionBanner } from "@/components/offline/connection-banner";
import { NavigationProgress } from "@/components/navigation/navigation-progress";
import { OfflineCopies } from "@/components/offline/offline-copies";
import { Toaster } from "@/components/ui/sonner";
import { ACCOUNT_PATH } from "@/lib/accounts/account-paths";
import { getCurrentAccount } from "@/lib/auth/current-account";
import {
  type AppRole,
  LOGIN_PATH,
  SESSION_EXPIRED_PATH,
  homeForRole,
} from "@/lib/auth/roles";
import { type Bell, loadBell } from "@/lib/notices/data";
import { NOTICES_PATH } from "@/lib/notices/paths";
import { siteName } from "@/lib/site";
import { createClient } from "@/lib/supabase/server";

import { DOCUMENTS_HREF } from "./nav-config";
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
      accountHref={ACCOUNT_PATH[role]}
      documentsHref={DOCUMENTS_HREF[role]}
      trigger={trigger}
    />
  );
}

/** Without it the rest of the app works the same. */
const NO_BELL: Bell = { unread: 0, mark: "", news: [] };

/** Her unread notices, read once for the bell and the message. */
const bellOf = cache(async (userId: string, role: AppRole): Promise<Bell> => {
  try {
    return await loadBell(await createClient(), userId, role, new Date());
  } catch (error) {
    console.error(`bell: ${error instanceof Error ? error.message : "unknown error"}`);
    return NO_BELL;
  }
});

async function HeaderBell({ role }: { role: AppRole }) {
  const { id } = await requireAccount(role);
  return (
    <>
      <NoticeBell href={NOTICES_PATH[role]} unread={(await bellOf(id, role)).unread} />
      <PushSync userId={id} />
    </>
  );
}

/** What happened for her, on any screen, and the screen up to date when it happens (ADR-0039). */
async function LiveNotices({ role }: { role: AppRole }) {
  const { id } = await requireAccount(role);
  const { mark, news } = await bellOf(id, role);
  return (
    <NoticeMessage
      userId={id}
      mark={mark}
      news={news}
      centerHref={NOTICES_PATH[role]}
      markReadAction={markNoticesReadAction}
    />
  );
}

/** Without signal: what to say on the screens that are open, and what to keep for later (ADR-0027). */
async function Offline({ role }: { role: AppRole }) {
  const { id } = await requireAccount(role);
  return (
    <>
      <ConnectionBanner renderedAt={new Date().toISOString()} />
      <OfflineCopies role={role} userId={id} />
    </>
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
 * Mobile (< md), every role (owner decisions L53, L55): the "Admin | Entrenador |
 * Deportista · movil · *" artboards: header with the 36 px icon logo on the left and the
 * 40 px avatar on the right (padding 16 px), the 28 px title 24 px below, the content
 * (bottom padding 112 px) and the inset bottom bar.
 *
 * The bell beside the avatar is not in the artboards (ADR-0039): they draw "Notificaciones"
 * and not the way to it.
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
            <div className="flex items-center gap-3">
              <Suspense fallback={<AvatarPlaceholder trigger="board" />}>
                <HeaderBell role={role} />
              </Suspense>
              <Suspense fallback={<AvatarPlaceholder trigger="board" />}>
                <HeaderUserMenu role={role} trigger="board" />
              </Suspense>
            </div>
          </div>
          <ShellTitle role={role} />
        </header>
        <Suspense fallback={null}>
          <LiveNotices role={role} />
        </Suspense>
        <Suspense fallback={null}>
          <Offline role={role} />
        </Suspense>
        <NavigationProgress />
        <main id="contenido" className="flex flex-1 flex-col gap-4">
          {children}
        </main>
      </div>

      <BottomNav role={role} />
      {/* One for every screen: what was saved is said also after going to another one. */}
      <Toaster position="top-center" />
    </div>
  );
}
