import type { PaymentBadge as Badge } from "@/lib/payments/athlete";

import { badgeTones } from "./styles";

export function PaymentBadge({ badge }: { badge: Badge }) {
  return <span className={badgeTones[badge.tone]}>{badge.label}</span>;
}

export function RejectedBadge() {
  return <span className={badgeTones.rejected}>Rechazado</span>;
}
