import { Toaster } from "@/components/ui/sonner";

/** Keeps the toast of a save visible while the class opens and closes. */
export default function CoachAttendanceLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      {children}
      <Toaster position="top-center" />
    </>
  );
}
