"use client";

import { cn } from "cn";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { secondaryButton } from "@/components/admin/athletes/styles";
import { shellDangerText } from "@/components/app-shell/shell-styles";
import { ConfirmDelete } from "@/components/confirm-delete";
import { DELETE_WORD, type DeleteManyResult, documentCount } from "@/lib/documents/document";

/*
 * "Admin · movil|tablet|escritorio · documentos eliminar todos": of one athlete or of everybody,
 * with how many are lost and the word typed. The database deletes them all or none, so the
 * artboard with a part left to retry never happens.
 */

export const DELETE_ALL_ERROR = "No pudimos eliminar los documentos. Todo sigue como antes. Inténtalo de nuevo.";
export const COUNT_CHANGED = "La cantidad de documentos cambió. Cierra este aviso, revisa la lista y vuelve a intentarlo.";

const deletedText = (count: number) =>
  count === 1 ? "Se eliminó 1 documento" : `Se eliminaron ${documentCount(count)}`;

export function DeleteAll({
  label,
  text,
  action,
  focusAfter,
}: {
  /** The button that opens the dialog and the one that deletes say the same. */
  label: string;
  text: string;
  action: (typed: string) => Promise<DeleteManyResult>;
  focusAfter?: React.RefObject<HTMLElement | null>;
}) {
  const router = useRouter();

  async function run(typed: string): Promise<string | null> {
    const result = await action(typed).catch((): DeleteManyResult => ({ status: "error" }));
    if (result.status === "deleted") {
      toast.success(deletedText(result.count));
      return null;
    }
    if (result.status !== "changed") return DELETE_ALL_ERROR;
    router.refresh();
    return COUNT_CHANGED;
  }

  return (
    <ConfirmDelete
      trigger={
        <button type="button" className={cn(secondaryButton, shellDangerText, "w-full md:w-auto")}>
          {label}
        </button>
      }
      title="¿Eliminar todos los documentos?"
      text={text}
      confirm={label}
      word={DELETE_WORD}
      run={run}
      focusAfter={focusAfter}
    />
  );
}
