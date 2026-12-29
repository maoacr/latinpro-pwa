/*
 * The admin shell reads `usePathname()` outside <Suspense> (title and navigation), and
 * with a dynamic `[id]` the pathname only exists per request: this screen renders per
 * request instead of shipping a static shell, the same as the athlete profile.
 *
 * It belongs to the layout, not to the page: declared on the page, a client
 * navigation from the list renders the form twice (the streamed server copy and the
 * client one both stay in the DOM). Wrapping the shell's pathname reads in <Suspense>
 * (src/components/app-shell) would remove the need for this.
 */
export const instant = false;

/** "Editar paquete" (S12). */
export default function EditPackageLayout({ children }: { children: React.ReactNode }) {
  return children;
}
