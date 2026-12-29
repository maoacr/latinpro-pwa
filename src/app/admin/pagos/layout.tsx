import { Toaster } from "@/components/ui/sonner";

/** Admin payment screens (S4). The toaster keeps a viewer's success toast visible in the inbox. */
export default function AdminPaymentsLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      {children}
      <Toaster position="top-center" />
    </>
  );
}
