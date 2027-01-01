import { Toaster } from "@/components/ui/sonner";

/** Accounts of the admins: one toaster for all, so what was saved is still seen back on the list. */
export default function AdminAccountsLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      {children}
      <Toaster position="top-center" />
    </>
  );
}
