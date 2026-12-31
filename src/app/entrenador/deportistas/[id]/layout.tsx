/*
 * The shell reads `usePathname()` outside <Suspense> and with a dynamic `[id]` it only exists
 * per request: this screen renders per request, as the profile of the admin does.
 */
export const instant = false;

export default function CoachAthleteLayout({ children }: { children: React.ReactNode }) {
  return children;
}
