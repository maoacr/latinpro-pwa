import { badgeTones } from "@/components/payments/styles";
import { type GroupClassState, STATE_LABEL } from "@/lib/schedule/agenda";

/** "Cancelada" or "Reposición"; a usual class has none. */
export function StateBadge({ state }: { state: GroupClassState }) {
  if (state === "usual") return null;
  return <span className={state === "cancelled" ? badgeTones.danger : badgeTones.info}>{STATE_LABEL[state]}</span>;
}
