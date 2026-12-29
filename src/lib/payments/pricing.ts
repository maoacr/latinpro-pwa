/*
 * Monthly charge pricing (ADR-0009, ADR-0013), frozen when the charge is created. Same
 * rule as public.create_monthly_charges(): the personalized amount is the price of the
 * active tier with exactly that quantity, otherwise unit price x quantity (no tier
 * combinations; ADR-0013 leaves this open).
 */

export type PersonalizedTier = {
  id: string;
  quantity: number;
  priceCop: number;
  active: boolean;
};

export type PersonalizedPrice = { amountCop: number; tierId: string | null };

export function personalizedPrice(
  quantity: number,
  unitPriceCop: number,
  tiers: readonly PersonalizedTier[],
): PersonalizedPrice {
  if (!Number.isInteger(quantity) || quantity < 0) {
    throw new RangeError("La cantidad de clases personalizadas debe ser un entero mayor o igual a 0.");
  }
  if (quantity === 0) return { amountCop: 0, tierId: null };
  const tier = tiers.find((candidate) => candidate.active && candidate.quantity === quantity);
  if (tier) return { amountCop: tier.priceCop, tierId: tier.id };
  return { amountCop: unitPriceCop * quantity, tierId: null };
}

export type ChargeInput = {
  packagePriceCop: number;
  personalizedQty: number;
  unitPriceCop: number;
  tiers: readonly PersonalizedTier[];
};

export type ChargeAmounts = {
  personalizedAmountCop: number;
  tierId: string | null;
  totalCop: number;
};

/** Total of a month: package price + personalized amount. */
export function computeCharge(input: ChargeInput): ChargeAmounts {
  const { amountCop, tierId } = personalizedPrice(input.personalizedQty, input.unitPriceCop, input.tiers);
  return {
    personalizedAmountCop: amountCop,
    tierId,
    totalCop: input.packagePriceCop + amountCop,
  };
}
