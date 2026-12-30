import type { Metadata } from "next";

import { NoticesPage } from "@/components/notices/notices-page";

export const metadata: Metadata = {
  title: "Notificaciones",
  robots: { index: false },
};

export default function Page() {
  return <NoticesPage role="athlete" />;
}
