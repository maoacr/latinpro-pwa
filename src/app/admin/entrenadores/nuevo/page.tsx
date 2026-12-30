import type { Metadata } from "next";

import { CoachForm } from "@/components/admin/coaches/coach-form";

import { createCoachAction } from "../actions";

export const metadata: Metadata = {
  title: "Nuevo entrenador",
  robots: { index: false },
};

/** "Admin · … · entrenador alta" and, after saving, the credentials card. */
export default function NewCoachPage() {
  return <CoachForm action={createCoachAction} />;
}
