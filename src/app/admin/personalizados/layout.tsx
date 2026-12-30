import { Toaster } from "@/components/ui/sonner";

/** Personalized classes: one toaster, so "Clase agendada" is still seen back on the list. */
export default function PersonalizedClassesLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      {children}
      <Toaster position="top-center" />
    </>
  );
}
