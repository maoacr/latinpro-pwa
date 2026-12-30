import { Toaster } from "@/components/ui/sonner";

/** Agenda and its personalized classes: the toaster says that a mark was saved. */
export default function AgendaLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      {children}
      <Toaster position="top-center" />
    </>
  );
}
