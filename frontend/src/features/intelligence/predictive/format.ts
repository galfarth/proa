const months = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']

/** "2026-10" → "out/2026"; unknown formats are returned unchanged. */
export function monthLabel(value: string | null | undefined) {
  const match = value?.match(/^(\d{4})-(\d{2})$/)
  if (!match) return value ?? '—'
  return `${months[Number(match[2]) - 1]}/${match[1]}`
}

/** ["2026-07", …, "2026-09"] → "jul–set/2026"; across years "dez/2025–fev/2026". */
export function monthRange(values: string[] | null | undefined) {
  const valid = (values ?? []).filter(value => /^\d{4}-\d{2}$/.test(value)).sort()
  if (!valid.length) return null
  const first = monthLabel(valid[0])
  const last = monthLabel(valid.at(-1))
  if (first === last) return first
  return valid[0].slice(0, 4) === valid.at(-1)!.slice(0, 4) ? `${first.split('/')[0]}–${last}` : `${first}–${last}`
}

export const brl = (value: number) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value)

export const integer = (value: number) => value.toLocaleString('pt-BR')

export const modelNames: Record<string, string> = {
  BASELINE: 'Persistência (último mês)',
  RLM: 'Regressão linear múltipla',
  SVR: 'SVR',
  MLP: 'Rede neural MLP',
}

export const modelShortNames: Record<string, string> = {
  BASELINE: 'Persistência',
  RLM: 'RLM',
  SVR: 'SVR',
  MLP: 'MLP',
}

type RoutePlaces = { origin_city: string; origin_state: string; destination_city: string; destination_state: string }
/** "Rondonópolis/MT → Santos/SP". */
export const routeName = (route: RoutePlaces) =>
  `${route.origin_city}/${route.origin_state} → ${route.destination_city}/${route.destination_state}`
