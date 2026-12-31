"use client";

import { cn } from "cn";
import { useRouter } from "next/navigation";

import { secondaryButton } from "@/components/admin/athletes/styles";
import { ConfirmDelete } from "@/components/admin/confirm-delete";
import { shellDangerText } from "@/components/app-shell/shell-styles";
import { type DeleteGroupAction, type DeleteGroupResult, GROUPS_PATH, GROUP_MESSAGES } from "@/lib/groups/schema";

/*
 * "Admin · movil|tablet|escritorio · grupo borrar": destructive confirmation with the
 * number of athletes who lose the class. The artboard has no button that opens it; it is
 * "Borrar grupo" on the edit screen.
 */

export const DELETE_ERROR = "No pudimos borrar el grupo. Inténtalo de nuevo.";
export const DELETE_FORBIDDEN = "No tienes permiso para borrar grupos.";

const ERRORS: Record<Exclude<DeleteGroupResult["status"], "deleted">, string> = {
  "not-found": GROUP_MESSAGES.notFound,
  forbidden: DELETE_FORBIDDEN,
  error: DELETE_ERROR,
};

export function deleteGroupText(athletes: number): string {
  if (athletes === 0) return "No hay deportistas en este grupo. No se puede deshacer.";
  if (athletes === 1) {
    return "Hay 1 deportista en este grupo. Ella dejará de tener esta clase. No se puede deshacer.";
  }
  return `Hay ${athletes} deportistas en este grupo. Ellas dejarán de tener esta clase. No se puede deshacer.`;
}

export function DeleteGroup({
  name,
  athletes,
  action,
}: {
  name: string;
  athletes: number;
  action: DeleteGroupAction;
}) {
  const router = useRouter();

  async function run(): Promise<string | null> {
    const { status } = await action().catch((): DeleteGroupResult => ({ status: "error" }));
    if (status !== "deleted") return ERRORS[status];
    router.push(GROUPS_PATH);
    return null;
  }

  return (
    <ConfirmDelete
      trigger={
        <button type="button" className={cn(secondaryButton, shellDangerText, "w-full md:w-auto")}>
          Borrar grupo
        </button>
      }
      title={`¿Borrar el grupo ${name}?`}
      text={deleteGroupText(athletes)}
      confirm="Borrar grupo"
      run={run}
    />
  );
}
