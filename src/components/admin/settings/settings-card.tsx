import { sectionCard, sectionTitle } from "@/components/payments/styles";

/** A card of "Configuración": its title, at the same height with or without a link beside it. */
export function SettingsCard({
  titleId,
  title,
  action,
  children,
}: {
  titleId: string;
  title: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className={sectionCard} aria-labelledby={titleId}>
      <div data-slot="card-header" className="flex min-h-7 flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h2 id={titleId} className={sectionTitle}>
          {title}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}
