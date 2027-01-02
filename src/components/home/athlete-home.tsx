import { cn } from "cn";
import Link from "@/components/navigation/app-link";

import { pageSubtitle, pageTitle, primaryButton, secondaryButton, sectionCard } from "@/components/admin/athletes/styles";
import { Icon } from "@/components/app-shell/icons";
import { shellCyanText, shellFocus } from "@/components/app-shell/shell-styles";
import { textButton } from "@/components/attendance/styles";
import { PaymentBadge, RejectedBadge } from "@/components/payments/payment-badge";
import { amountLarge, reasonBox, sectionTitle } from "@/components/payments/styles";
import { CHANGE_TITLE, waitingText } from "@/components/guardians/words";
import { TurnOnNote } from "@/components/notices/turn-on-note";
import { ProgressBar } from "@/components/progress-bar";
import { ClassChanges } from "@/components/schedule/class-changes";
import { EMPTY_TEXT, EMPTY_TITLE } from "@/components/schedule/empty-classes";
import { bogotaDate } from "@/lib/attendance/dates";
import { progressText } from "@/lib/documents/document";
import { OWN_DOCUMENTS_PATH } from "@/lib/documents/paths";
import { nextClassLabel, paymentLine, usageView } from "@/lib/home/athlete";
import type { AthleteHomeData } from "@/lib/home/athlete-data";
import { ONBOARDING_GUARDIAN_PATH } from "@/lib/onboarding/paths";
import { classCount } from "@/lib/personalized/classes";
import { ATHLETE_PERSONALIZED } from "@/lib/personalized/paths";
import { paymentBadge } from "@/lib/payments/athlete";
import type { AthletePayment } from "@/lib/payments/athlete-data";
import type { DueDays } from "@/lib/payments/due-days";
import { monthClassesLabel } from "@/lib/payments/first-month";
import { appliesFromLabel, formatCop, monthName, personalizedLabel } from "@/lib/plans/plan-choice";
import { whatsappUrl } from "@/lib/site";

import { buttonGrid, cardLabel, cardText, cardValue, greeting, greetingMeta } from "./styles";

/*
 * "Deportista · movil|tablet|escritorio · inicio [vacio]" (brief 4.1; ADR-0012, ADR-0013):
 * her next class, the payments that need her and the classes of her month, with the usage
 * bar of the "mi plan" artboard. No rooms (ADR-0036). The classes that changed go first and
 * the personalized ones still to book have their card (ADR-0038). The missing
 * documents have theirs, with the permission of her photos among them (ADR-0033, ADR-0040), and so
 * does another main guardian who has to accept the terms (L102).
 */

export const NO_PLAN_TITLE = "Aún no tienes un plan";

const CLASSES_PATH = "/deportista/clases";
const paymentPath = ({ period }: { period: string }) => `/deportista/pagos/${period.slice(0, 7)}`;

/** Sent back by the academy: she has to upload the receipt again (ADR-0012). */
const isRejected = (payment: AthletePayment) => payment.status === "pending" && payment.rejectionReason !== null;

function NoPlan() {
  return (
    <section className={sectionCard} aria-labelledby="sin-plan">
      <div className="flex flex-col items-center gap-4 p-6 text-center">
        <Icon name="list" className="size-10 text-muted-foreground" />
        <div>
          <h2 id="sin-plan" className={cn(pageTitle, "md:text-[1.75rem]")}>
            {NO_PLAN_TITLE}
          </h2>
          <p className={pageSubtitle}>
            La academia configurará tu plan pronto. Si tienes preguntas,{" "}
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={cn("rounded-lg underline underline-offset-4", shellCyanText, shellFocus)}
            >
              escríbenos por WhatsApp
            </a>
            .
          </p>
        </div>
      </div>
    </section>
  );
}

function NextClassCard({ next, now }: { next: AthleteHomeData["nextClass"]; now: Date }) {
  return (
    <section className={cn(sectionCard, "flex flex-col gap-4")} aria-labelledby="proxima-clase">
      <h2 id="proxima-clase" className={cardLabel}>
        Próxima clase
      </h2>
      <p className={cardValue}>{next ? nextClassLabel(next, now) : EMPTY_TITLE}</p>
      <p className={cardText}>{next ? next.detail : EMPTY_TEXT}</p>
      {next ? (
        <Link href={next.href} className={cn(textButton, "self-start")}>
          Ver detalle
        </Link>
      ) : null}
    </section>
  );
}

function PaymentCard({ payment, now, dueDays }: { payment: AthletePayment; now: Date; dueDays: DueDays }) {
  const rejected = isRejected(payment);
  return (
    <Link
      href={paymentPath(payment)}
      className={cn(sectionCard, "flex flex-col gap-4 text-foreground no-underline", shellFocus)}
    >
      <span className="flex items-center justify-between gap-4">
        <span className={sectionTitle}>Pago de {monthName(payment.period)}</span>
        {rejected ? <RejectedBadge /> : <PaymentBadge badge={paymentBadge(payment, now, dueDays)} />}
      </span>
      <span className={amountLarge}>{formatCop(payment.totalCop)}</span>
      {rejected ? <span className={reasonBox}>Motivo: {payment.rejectionReason}</span> : null}
      <span className={cardText}>{paymentLine(payment, now, dueDays)}</span>
    </Link>
  );
}

function ToBookCard({ count }: { count: number }) {
  return (
    <section className={cn(sectionCard, "flex flex-col gap-4")} aria-labelledby="por-agendar">
      <h2 id="por-agendar" className={cardLabel}>
        Clases personalizadas
      </h2>
      <p className={cardValue}>{`${classCount(count)} por agendar`}</p>
      <p className={cardText}>Escoge el día y la hora. La academia te asigna el entrenador.</p>
      <Link href={ATHLETE_PERSONALIZED.book} className={cn(textButton, "self-start")}>
        Agendar clase
      </Link>
    </section>
  );
}

function GuardianChangeCard({ name }: { name: string }) {
  return (
    <section className={cn(sectionCard, "flex flex-col gap-4")} aria-labelledby="cambio-acudiente">
      <h2 id="cambio-acudiente" className={cardLabel}>
        {CHANGE_TITLE}
      </h2>
      <p className={cardText}>{waitingText(name)}</p>
      <Link href={ONBOARDING_GUARDIAN_PATH} className={cn(textButton, "self-start")}>
        Aceptar los términos
      </Link>
    </section>
  );
}

function DocumentsCard({ documents }: Pick<AthleteHomeData, "documents">) {
  return (
    <section className={cn(sectionCard, "flex flex-col gap-4")} aria-labelledby="documentos-pendientes">
      <h2 id="documentos-pendientes" className={cardLabel}>
        Documentos
      </h2>
      <p className={cardValue}>{progressText(documents)}</p>
      <Link href={OWN_DOCUMENTS_PATH.athlete} className={cn(textButton, "self-start")}>
        Ver documentos
      </Link>
    </section>
  );
}

type PlanText = { label: string; name: string; detail: string | null };

function planText({ current, scheduled, monthClasses }: AthleteHomeData["plan"], month: string): PlanText {
  const label = `Plan de ${monthName(month)}`;
  if (current) {
    const { name, personalizedQty } = current;
    return {
      label,
      name: name ?? "Paquete no disponible",
      detail: personalizedQty > 0 ? personalizedLabel(personalizedQty) : null,
    };
  }
  const starts = scheduled ? appliesFromLabel(scheduled.effectiveMonth) : null;
  if (monthClasses === null) return { label: "Tu plan", name: scheduled?.name ?? "Paquete no disponible", detail: starts };
  // In the month she joined she pays some classes, and her plan starts the next one (L59).
  return {
    label,
    name: monthClassesLabel(monthClasses, month),
    detail: [scheduled?.name, starts].filter(Boolean).join(" · ") || null,
  };
}

/** Also in her "Sin conexión" (ADR-0027): no amounts here. */
export function PlanCard({ month, plan, usage }: Pick<AthleteHomeData, "month" | "plan" | "usage">) {
  const { label, name, detail } = planText(plan, month);
  const view = usageView(usage);
  return (
    <section className={cn(sectionCard, "flex flex-col gap-4")} aria-labelledby="plan-del-mes">
      <h2 id="plan-del-mes" className={cardLabel}>
        {label}
      </h2>
      <p className={cardValue}>{name}</p>
      {detail ? <p className={cardText}>{detail}</p> : null}
      {view ? (
        <div className="flex flex-col gap-2">
          <p className={cn(cardText, "flex justify-between gap-4 text-[0.8125rem]")}>
            <span>{view.label}</span>
            {view.share === null ? null : <span>{`${view.share} %`}</span>}
          </p>
          {view.share === null ? null : <ProgressBar value={view.share} label="Clases tomadas este mes" />}
          {view.left || view.missed ? (
            <p className={cardText}>{[view.left, view.missed].filter(Boolean).join(" ")}</p>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

export function AthleteHome({ data, now }: { data: AthleteHomeData; now: Date }) {
  const { firstName, training, month, payments, dueDays, plan, usage, toBook, changes, cancelled } = data;
  const hasPlan = plan.current !== null || plan.scheduled !== null || plan.monthClasses !== null;
  const toPay = payments.filter(({ status }) => status === "pending");
  const [first] = toPay;

  return (
    <div className="flex flex-col gap-4">
      {hasPlan ? (
        <section className={cn(sectionCard, "flex flex-col gap-2")} aria-label="Bienvenida">
          <p className={greeting}>Hola, {firstName}</p>
          {training.map((label) => (
            <p key={label} className={greetingMeta}>
              {label}
            </p>
          ))}
        </section>
      ) : (
        <NoPlan />
      )}
      <ClassChanges changes={changes} cancelled={cancelled} today={bogotaDate(now)} />
      <TurnOnNote role="athlete" />
      {data.nextGuardian ? <GuardianChangeCard name={data.nextGuardian} /> : null}
      {hasPlan || data.nextClass ? <NextClassCard next={data.nextClass} now={now} /> : null}
      {data.documents.pending > 0 ? <DocumentsCard documents={data.documents} /> : null}
      {toBook > 0 ? <ToBookCard count={toBook} /> : null}
      {payments.map((payment) => (
        <PaymentCard key={payment.id} payment={payment} now={now} dueDays={dueDays} />
      ))}
      {hasPlan ? <PlanCard month={month} plan={plan} usage={usage} /> : null}
      {hasPlan || first ? (
        <div className={buttonGrid}>
          {first ? (
            <Link href={`${paymentPath(first)}/comprobante`} className={primaryButton}>
              {isRejected(first) ? "Subir de nuevo" : "Subir comprobante"}
              {toPay.length > 1 ? ` de ${monthName(first.period)}` : null}
            </Link>
          ) : null}
          <Link href={CLASSES_PATH} className={secondaryButton}>
            Ver mis clases
          </Link>
        </div>
      ) : null}
    </div>
  );
}
