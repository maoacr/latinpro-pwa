import { Suspense } from "react";

import { AdminHome } from "@/components/home/admin-home";
import { roleData } from "@/lib/auth/role-session";
import { loadAdminHome } from "@/lib/home/admin-data";

import { AdminHomeLoading } from "./skeleton";

async function Home() {
  return <AdminHome data={await roleData("admin", ({ supabase }) => loadAdminHome(supabase, new Date()))} />;
}

/** Admin "Inicio" ("Admin · movil|tablet|escritorio · inicio"). */
export default function AdminHomePage() {
  return (
    <Suspense fallback={<AdminHomeLoading />}>
      <Home />
    </Suspense>
  );
}
