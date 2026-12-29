import { Toaster } from "@/components/ui/sonner";

/*
 * The athlete shell reads `usePathname()` outside <Suspense> (title and navigation), and
 * with a dynamic `[mes]` the pathname only exists per request: these screens render per
 * request (same as the admin athlete profile).
 */
export const instant = false;

/** Screens of one monthly payment (S3). The toaster confirms the copy buttons. */
export default function PaymentMonthLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      {children}
      <Toaster position="top-center" />
    </>
  );
}
