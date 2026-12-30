/*
 * The admin shell reads `usePathname()` outside <Suspense>, and with a dynamic `[id]` the
 * pathname only exists per request: this screen renders per request, the same as the
 * package, group and athlete screens (see paquetes/[id]/layout.tsx).
 */
export const instant = false;

/** "Editar entrenador". */
export default function EditCoachLayout({ children }: { children: React.ReactNode }) {
  return children;
}
