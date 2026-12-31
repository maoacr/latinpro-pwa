/*
 * The shell reads `usePathname()` outside <Suspense>, and with a dynamic segment the pathname
 * only exists per request: this screen renders per request, like the payments of a month.
 */
export const instant = false;

export default function UploadDocumentLayout({ children }: { children: React.ReactNode }) {
  return children;
}
