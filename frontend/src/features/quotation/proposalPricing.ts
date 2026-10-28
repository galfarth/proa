export type PricingBasis = 'TOTAL' | 'PER_TON' | 'PER_TRIP'

export function proposalTotal(
  basis: PricingBasis,
  quotedValue: string,
  volume: string,
  tripCount: string,
) {
  const value = Number(quotedValue)
  if (!Number.isFinite(value) || value <= 0) return 0
  if (basis === 'PER_TON') return value * Number(volume)
  if (basis === 'PER_TRIP') return value * Number(tripCount)
  return value
}

export function suggestedTripCount(volume: string, vehicleCapacity: string | undefined) {
  const total = Number(volume)
  const capacity = Number(vehicleCapacity)
  return Number.isFinite(total) && Number.isFinite(capacity) && total > 0 && capacity > 0
    ? Math.ceil(total / capacity)
    : 0
}

export const pricingLabels: Record<PricingBasis, string> = {
  TOTAL: 'Valor total do frete (R$)',
  PER_TON: 'Valor do frete por tonelada (R$/t)',
  PER_TRIP: 'Valor do frete por viagem (R$/viagem)',
}
