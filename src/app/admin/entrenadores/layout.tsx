import { Toaster } from "@/components/ui/sonner";

/** Coach screens: one toaster for all, so "Datos guardados" is still seen back on the list. */
export default function CoachesLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      {children}
      <Toaster position="top-center" />
    </>
  );
}
