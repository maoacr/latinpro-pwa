import { Suspense } from "react";

import { AthleteListLoading } from "@/components/admin/athletes/athlete-list-states";
import { AdminHome } from "@/components/home/admin-home";
import { roleSession } from "@/lib/auth/role-session";
import { loadAdminHome } from "@/lib/home/admin-data";

async function Home() {
  const session = await roleSession("admin", { redirectAway: true });
  if (!session) return null;
  return <AdminHome data={await loadAdminHome(session.supabase, new Date())} />;
}

/** Admin "Inicio" ("Admin · movil|tablet|escritorio · inicio"). */
export default function AdminHomePage() {
  return (
    <Suspense fallback={<AthleteListLoading />}>
      <Home />
    </Suspense>
  );
}
