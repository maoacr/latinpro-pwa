import type { Metadata } from "next";

import { AppShell } from "@/components/app-shell/app-shell";

export const metadata: Metadata = {
  title: "Inicio",
  robots: { index: false },
};

/** Private area of the admin role (S4). Protected by `src/proxy.ts` and the shell. */
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <AppShell role="admin">{children}</AppShell>;
}
