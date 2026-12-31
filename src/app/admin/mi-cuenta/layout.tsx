import { Toaster } from "@/components/ui/sonner";

/** The toaster lives here so "Datos actualizados" stays visible back in "Mi cuenta". */
export default function MyAccountLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      {children}
      <Toaster position="top-center" />
    </>
  );
}
