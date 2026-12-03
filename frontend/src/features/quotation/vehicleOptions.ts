import type { Capability } from '../fleet/FleetPanel'

export type VehicleOption = { key: string; typeId: string; name: string; capability?: Capability }
type VehicleType = { id: string; name: string; is_active: boolean }

/** Fleet capacities first, then declared vehicle types that have no capacity yet. */
export function vehicleOptions(capabilities: Capability[], types: VehicleType[], requiredType?: string | null): VehicleOption[] {
  const fleet = capabilities.filter(item => item.is_active).map(item => ({ key: item.id, typeId: item.vehicle_type_id, name: item.vehicle_type_name, capability: item }))
  const declared = types.filter(type => type.is_active && !fleet.some(item => item.typeId === type.id)).map(type => ({ key: type.id, typeId: type.id, name: type.name }))
  return [...fleet, ...declared].filter(option => !requiredType || option.typeId === requiredType)
}
