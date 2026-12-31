import { Toaster } from "@/components/ui/sonner";

/** The toaster lives here so "Documento subido" stays visible back in the list. */
export default function DocumentsLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      {children}
      <Toaster position="top-center" />
    </>
  );
}
