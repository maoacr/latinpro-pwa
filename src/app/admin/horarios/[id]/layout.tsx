/*
 * The admin shell reads `usePathname()` outside <Suspense>, and with a dynamic `[id]` the
 * pathname only exists per request: this screen renders per request, the same as the
 * package and athlete screens (see paquetes/[id]/layout.tsx).
 */
export const instant = false;

/** "Editar grupo". */
export default function EditGroupLayout({ children }: { children: React.ReactNode }) {
  return children;
}
