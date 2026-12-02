export const vehicleCategories = { LIGHT: 'Leve', RIGID: 'Caminhão rígido', TRACTOR: 'Cavalo mecânico', COMBINATION: 'Combinação (cavalo + reboques)' } as const

/** Axles count the whole vehicle or composition, as in the ANTT floor table. */
export function vehicleTypeSummary(category?: string | null, axles?: number | string | null) {
  const label = vehicleCategories[category as keyof typeof vehicleCategories]
  return [label, axles ? `${axles} eixos` : 'Eixos não informados'].filter(Boolean).join(' · ')
}
