import { Toaster } from "@/components/ui/sonner";

/** Groups, hours and closures: one toaster, so what was saved is still said back on the list. */
export default function SchedulesLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      {children}
      <Toaster position="top-center" />
    </>
  );
}
