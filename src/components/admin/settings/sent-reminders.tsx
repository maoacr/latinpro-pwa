import { cn } from "cn";
import Link from "@/components/navigation/app-link";

import { listDivider, rowMeta, rowName, secondaryButton, sectionCard } from "@/components/admin/athletes/styles";
import { SegmentedLinks } from "@/components/admin/segmented-links";
import { Icon } from "@/components/app-shell/icons";
import { shellSoftText } from "@/components/app-shell/shell-styles";
import { badgeTones, emptyCard, emptyTitle } from "@/components/payments/styles";
import { momentLabel } from "@/lib/attendance/dates";
import type { ReminderKind, ReminderStatus, SentReminder } from "@/lib/notices/data";
import { reminderSubject, remindersHref } from "@/lib/notices/reminders";

/*
 * "Admin · movil|tablet|escritorio · recordatorios": what was sent to each athlete. The chip
 * says how far the notice got. "Entregado" of the artboard is "Enviado" here: the push service
 * answers that it took the notice, never that the phone showed it.
 */

const STATUS: Record<ReminderStatus, { label: string; tone: keyof typeof badgeTones }> = {
  sent: { label: "Enviado", tone: "info" },
  pending: { label: "Enviando", tone: "neutral" },
  sending: { label: "Enviando", tone: "neutral" },
  no_device: { label: "Solo en la app", tone: "award" },
  failed: { label: "No salió", tone: "danger" },
  skipped: { label: "No salió", tone: "danger" },
};

const TABS: readonly { kind: ReminderKind; label: string }[] = [
  { kind: "payment_due", label: "Pago" },
  { kind: "class_reminder", label: "Clase" },
];

export function SentReminders({
  kind,
  page,
  reminders,
  hasMore,
}: {
  kind: ReminderKind;
  page: number;
  reminders: readonly SentReminder[];
  hasMore: boolean;
}) {
  return (
    <div className="flex flex-col gap-6">
      <p className={cn("m-0 text-[0.9375rem] leading-[1.55]", shellSoftText)}>
        “Solo en la app” es quien no ha activado las notificaciones en su celular.
      </p>
      <SegmentedLinks
        label="Tipo"
        items={TABS.map((tab) => ({ label: tab.label, href: remindersHref(tab.kind), current: tab.kind === kind }))}
      />
      {reminders.length === 0 ? (
        <section className={emptyCard} aria-labelledby="sin-recordatorios">
          <Icon name="bell" className="size-8 text-muted-foreground" />
          <h2 id="sin-recordatorios" className={emptyTitle}>
            Aún no hay recordatorios
          </h2>
        </section>
      ) : (
        <section className={cn(sectionCard, "py-2 md:py-4")} aria-label="Recordatorios enviados">
          <ul className="m-0 list-none p-0">
            {reminders.map((reminder) => (
              <li key={reminder.id} className={cn("flex items-center justify-between gap-4 py-4", listDivider)}>
                <div className="flex min-w-0 flex-col gap-1">
                  <p className={rowName}>{`${reminderSubject(reminder.content)} · ${reminder.athleteName}`}</p>
                  <p className={rowMeta}>{momentLabel(reminder.at)}</p>
                </div>
                <span className={badgeTones[STATUS[reminder.status].tone]}>{STATUS[reminder.status].label}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {page > 1 || hasMore ? (
        <nav aria-label="Páginas" className="flex flex-wrap gap-4">
          {page > 1 ? (
            <Link href={remindersHref(kind, page - 1)} className={secondaryButton}>
              Más recientes
            </Link>
          ) : null}
          {hasMore ? (
            <Link href={remindersHref(kind, page + 1)} className={secondaryButton}>
              Anteriores
            </Link>
          ) : null}
        </nav>
      ) : null}
    </div>
  );
}
