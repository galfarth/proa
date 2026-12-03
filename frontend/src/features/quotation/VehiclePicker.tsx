import { useState } from 'react'
import type { MasterDataRecord } from '../master-data/types'
import { useResource } from './api'

type Group = { key: string; title: string; hint: string }

/** Vehicle categories of the controlled catalog, most common for bulk freight first. */
const GROUPS: Group[] = [
  { key: 'COMBINATION', title: 'Carretas e combinações', hint: 'Cavalo + implemento, de 5 a 9 eixos' },
  { key: 'RIGID', title: 'Caminhões', hint: 'Toco, truck e bitruck' },
  { key: 'LIGHT', title: 'Leves', hint: 'VUC, 3/4 e utilitários' },
  { key: 'TRACTOR', title: 'Só cavalo mecânico', hint: 'Tração; o implemento é da operação' },
]
const OTHER: Group = { key: 'OTHER', title: 'Outros', hint: 'Sem categoria cadastrada' }

/** "Carreta LS 6 eixos" -> "Carreta LS"; the axle count is shown on its own. */
const shortName = (name: string) => name.replace(/\s*\(?\b\d+\s*eixos?\)?/i, '').trim() || name
const groupOf = (vehicle: MasterDataRecord) => GROUPS.some(group => group.key === vehicle.category) ? vehicle.category! : OTHER.key

export function VehiclePicker({ value, onChange }: { value: string; onChange: (id: string, name: string) => void }) {
  const catalog = useResource<{ items: MasterDataRecord[] }>('/vehicle-types?active=true&page_size=100')
  const vehicles = [...(catalog.data?.items ?? [])].sort((a, b) => (a.axle_count ?? 0) - (b.axle_count ?? 0) || a.name.localeCompare(b.name, 'pt-BR'))
  const groups = [...GROUPS, OTHER].filter(group => vehicles.some(vehicle => groupOf(vehicle) === group.key))
  const selected = vehicles.find(vehicle => vehicle.id === value)
  const [open, setOpen] = useState<string>()
  const current = open ?? (selected ? groupOf(selected) : groups[0]?.key)
  const visible = vehicles.filter(vehicle => groupOf(vehicle) === current)

  return <fieldset className="vehicle-picker">
    <legend>Tipo de veículo <small>opcional</small></legend>
    <p className="vehicle-picker__hint">Escolha a categoria e o veículo pelo número de eixos. Sem preferência, cada transportadora indica o veículo na proposta.</p>
    {catalog.loading ? <p className="vehicle-picker__hint" role="status">Carregando tipos de veículo…</p>
      : catalog.error ? <p className="quote-field-error" role="alert">Não foi possível carregar os tipos de veículo. <button type="button" className="vehicle-picker__retry" onClick={catalog.reload}>Tentar novamente</button></p>
        : <>
          <div className="vehicle-picker__groups" role="group" aria-label="Categoria do veículo">
            {groups.map(group => <button key={group.key} type="button" aria-pressed={group.key === current} className={group.key === current ? 'is-active' : ''} onClick={() => setOpen(group.key)}>
              <strong>{group.title}</strong><small>{group.hint}</small>
            </button>)}
          </div>
          <div className="vehicle-picker__options" role="radiogroup" aria-label="Tipo de veículo">
            <label className={`vehicle-option vehicle-option--any${value ? '' : ' is-checked'}`}>
              <input type="radio" name="vehicle_type_id" checked={!value} onChange={() => onChange('', '')} />
              <span className="vehicle-option__name">Sem preferência</span>
              <span className="vehicle-option__axles">Qualquer veículo</span>
            </label>
            {visible.map(vehicle => <label key={vehicle.id} className={`vehicle-option${vehicle.id === value ? ' is-checked' : ''}`}>
              <input type="radio" name="vehicle_type_id" aria-label={vehicle.name} checked={vehicle.id === value} onChange={() => onChange(vehicle.id, vehicle.name)} />
              <span className="vehicle-option__name">{shortName(vehicle.name)}</span>
              {vehicle.axle_count ? <span className="vehicle-option__axles"><span className="vehicle-option__dots" aria-hidden="true">{Array.from({ length: vehicle.axle_count }, (_, i) => <i key={i} />)}</span>{vehicle.axle_count} eixos</span> : <span className="vehicle-option__axles">Eixos não informados</span>}
            </label>)}
          </div>
          {selected && groupOf(selected) !== current && <p className="vehicle-picker__hint" role="status">Selecionado: <strong>{selected.name}</strong></p>}
        </>}
  </fieldset>
}
