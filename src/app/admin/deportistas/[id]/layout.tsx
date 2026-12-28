import { Toaster } from "@/components/ui/sonner";

/*
 * The admin shell reads `usePathname()` outside <Suspense> (title and navigation), and
 * with a dynamic `[id]` the pathname only exists per request: these screens render per
 * request instead of shipping a static shell. Wrapping the shell's pathname reads in
 * <Suspense> (src/components/app-shell) would remove the need for this.
 */
export const instant = false;

/**
 * Profile screens of one athlete (S8). The toaster lives here so the success toast of
 * a sub-screen ("Cambiar nivel", "Retirar"…) stays visible after returning to the
 * profile.
 */
export default function AthleteProfileLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      {children}
      <Toaster position="top-center" />
    </>
  );
}
