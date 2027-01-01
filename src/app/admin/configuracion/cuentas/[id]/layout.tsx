/*
 * With a dynamic `[id]` the pathname only exists per request: these screens render per request,
 * the same as the ones of a coach (see entrenadores/[id]/layout.tsx).
 */
export const instant = false;

export default function AdminAccountLayout({ children }: { children: React.ReactNode }) {
  return children;
}
