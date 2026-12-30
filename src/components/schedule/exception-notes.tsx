import { note, warningNote } from "@/components/admin/athletes/styles";
import { type HoursException, exceptionHours } from "@/lib/hours/hours";

/** "La academia cierra · Todo el día · Año Nuevo": closures and extra hours of a date (ADR-0038). */
export const exceptionText = (item: HoursException) =>
  [item.kind === "closed" ? "La academia cierra" : "La academia abre horas extra", exceptionHours(item), item.reason]
    .filter(Boolean)
    .join(" · ");

export function ExceptionNotes({ exceptions }: { exceptions: readonly HoursException[] }) {
  return exceptions.map((item) => (
    <p key={item.id} role="note" className={`${item.kind === "closed" ? warningNote : note} m-0`}>
      {exceptionText(item)}
    </p>
  ));
}
