import { UFS } from '../../utils/uf'
import { vehicleCategories } from '../master-data/vehicleTypes'
import { State } from '../quotation/ui'

const REGIONS: [string, string[]][] = [
  ['Norte', ['AC', 'AM', 'AP', 'PA', 'RO', 'RR', 'TO']],
  ['Nordeste', ['AL', 'BA', 'CE', 'MA', 'PB', 'PE', 'PI', 'RN', 'SE']],
  ['Centro-Oeste', ['DF', 'GO', 'MS', 'MT']],
  ['Sudeste', ['ES', 'MG', 'RJ', 'SP']],
  ['Sul', ['PR', 'RS', 'SC']],
]

function toggle(list: string[], value: string, on: boolean) {
  return on ? [...list.filter(item => item !== value), value] : list.filter(item => item !== value)
}

/** Coverage states chosen by region instead of typed as free text. */
export function CoveragePicker({ value, onChange }: { value: string[]; onChange: (value: string[]) => void }) {
  const selected = new Set(value)
  return <fieldset className="company-picker">
    <legend>Estados de cobertura <small>{selected.size ? `${selected.size} de ${UFS.length} UFs` : 'Nenhuma UF selecionada'}</small></legend>
    <div className="company-picker__bulk">
      <button type="button" onClick={() => onChange([...UFS])}>Todo o Brasil</button>
      <button type="button" disabled={!selected.size} onClick={() => onChange([])}>Limpar</button>
    </div>
    {REGIONS.map(([region, states]) => {
      const all = states.every(uf => selected.has(uf))
      return <div key={region} className="company-picker__group">
        <button type="button" className="company-picker__region" aria-pressed={all} onClick={() => onChange(all ? value.filter(uf => !states.includes(uf)) : [...new Set([...value, ...states])])}>{region}</button>
        <div className="company-picker__chips">{states.map(uf => <label key={uf} className={selected.has(uf) ? 'is-on' : ''}>
          <input type="checkbox" checked={selected.has(uf)} onChange={event => onChange(toggle(value, uf, event.target.checked))} />{uf}
        </label>)}</div>
      </div>
    })}
  </fieldset>
}

export type VehicleOption = { id: string; name: string; code: string; category?: string | null; axle_count?: number | null }

/** Vehicle types grouped by category, ordered by axles, so similar trucks sit together. */
export function VehicleTypePicker({ options, loading, error, retry, value, onChange }: { options?: VehicleOption[]; loading: boolean; error?: string; retry: () => void; value: string[]; onChange: (value: string[]) => void }) {
  if (loading || error || !options) return <fieldset className="company-picker"><legend>Tipos de veículo</legend><State loading={loading} error={error} retry={retry} /></fieldset>
  const categories = Object.keys(vehicleCategories) as (keyof typeof vehicleCategories)[]
  const grouped = [...categories.map(category => [vehicleCategories[category], options.filter(option => option.category === category)] as const),
    ['Outros', options.filter(option => !categories.includes(option.category as keyof typeof vehicleCategories))] as const]
  return <fieldset className="company-picker">
    <legend>Tipos de veículo <small>{value.length ? `${value.length} selecionado(s)` : 'Nenhum selecionado'}</small></legend>
    <p className="quote-caption">Marque os veículos que a transportadora opera. Eles orientam a compatibilidade com as oportunidades.</p>
    <div className="company-picker__vehicles">{grouped.filter(([, items]) => items.length).map(([label, items]) => <div key={label} className="company-picker__group">
      <strong>{label}</strong>
      {[...items].sort((a, b) => (a.axle_count ?? 99) - (b.axle_count ?? 99) || a.name.localeCompare(b.name, 'pt-BR')).map(option => <label key={option.id} className={`company-picker__vehicle${value.includes(option.id) ? ' is-on' : ''}`}>
        <input type="checkbox" checked={value.includes(option.id)} onChange={event => onChange(toggle(value, option.id, event.target.checked))} />
        <span>{option.name}<small>{option.axle_count ? `${option.axle_count} eixos` : 'Eixos não informados'} · {option.code}</small></span>
      </label>)}
    </div>)}</div>
  </fieldset>
}
