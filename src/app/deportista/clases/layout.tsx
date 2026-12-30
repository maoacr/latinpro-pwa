import { Toaster } from "@/components/ui/sonner";

/** Her classes: one toaster, so "Clase agendada" is still seen back on the list. */
export default function ClassesLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      {children}
      <Toaster position="top-center" />
    </>
  );
}
