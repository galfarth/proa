import { quantity } from './format'

/** The plausible capacity per vehicle the API derives for each vehicle type. */
type PayloadFields = { name?: string; typical_payload_t?: string | number | null; payload_min_t?: string | number | null; payload_max_t?: string | number | null }
export type PayloadRange = { name: string; min: number; max: number; typical: number | null }

export function payloadRange(vehicle?: PayloadFields | null): PayloadRange | null {
  if (!vehicle || vehicle.payload_min_t == null || vehicle.payload_max_t == null) return null
  return { name: vehicle.name ?? 'este veículo', min: Number(vehicle.payload_min_t), max: Number(vehicle.payload_max_t), typical: vehicle.typical_payload_t == null ? null : Number(vehicle.typical_payload_t) }
}

export function payloadHint(range: PayloadRange | null) {
  if (!range) return undefined
  return range.typical ? `Típico para este veículo: ${quantity(range.typical)} t` : `Entre ${quantity(range.min)} e ${quantity(range.max)} t`
}

/** Same message the API returns, so the form can warn before saving. */
export function payloadError(value: string, range: PayloadRange | null) {
  const capacity = Number(value)
  if (!value || !range || !Number.isFinite(capacity) || (capacity >= range.min && capacity <= range.max)) return undefined
  return `Capacidade por veículo fora do esperado para ${range.name} (entre ${quantity(range.min)} e ${quantity(range.max)} t).`
}
