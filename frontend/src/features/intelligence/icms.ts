// General interstate freight rate: Senate Resolution 22/1989, art. 1.
// This is a reference only; special regimes and intrastate rules require review.
export function interstateIcms(origin: string, destination: string): number | null {
  if (!origin || !destination || origin === destination) return null
  const southSoutheast = ['PR', 'SC', 'RS', 'SP', 'RJ', 'MG']
  const destinations = ['AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'PA', 'PB', 'PE', 'PI', 'RN', 'RO', 'RR', 'SE', 'TO']
  return southSoutheast.includes(origin) && destinations.includes(destination) ? 7 : 12
}
