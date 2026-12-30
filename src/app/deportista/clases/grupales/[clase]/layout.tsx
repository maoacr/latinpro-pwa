/*
 * The shell reads `usePathname()` outside <Suspense> (title and navigation), and with a
 * dynamic `[clase]` the pathname only exists per request: these screens render per request
 * (same as the athlete profile).
 */
export const instant = false;

export default function GroupClassLayout({ children }: { children: React.ReactNode }) {
  return children;
}
