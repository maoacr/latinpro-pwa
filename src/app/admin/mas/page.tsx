import type { Metadata } from "next";

import { logout } from "@/app/login/actions";
import { MoreList } from "@/components/app-shell/more-list";

export const metadata: Metadata = { title: "Más" };

/**
 * Admin "Más" (mobile): the sections outside the bottom bar, from the "Estructura movil
 * mas" artboard (owner decision L55). From tablet up it goes to /admin.
 */
export default function AdminMore() {
  return <MoreList logoutAction={logout} />;
}
