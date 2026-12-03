import { quantity } from './format'
import { suggestedTripCount } from './proposalPricing'
import type { VehicleOption } from './vehicleOptions'

export function ProposalVehicles({ options, selected, onChange, volume, unit, requiredName, error, loading }: {
  options: VehicleOption[]; selected: string[]; onChange: (keys: string[]) => void
  volume: string; unit: string; requiredName?: string; error?: string; loading: boolean
}) {
  const fleet = options.filter(option => option.capability), declared = options.filter(option => !option.capability)
  const toggle = (key: string) => onChange(selected.includes(key) ? selected.filter(item => item !== key) : [...selected, key])
  const card = (option: VehicleOption) => {
    const trips = unit === 't' ? suggestedTripCount(volume, option.capability?.capacity_t) : 0
    return <label key={option.key} className={`proposal-vehicle${selected.includes(option.key) ? ' is-checked' : ''}`}>
      <input type="checkbox" aria-label={option.name} checked={selected.includes(option.key)} onChange={() => toggle(option.key)} />
      <span><strong>{option.name}</strong>
        {option.capability && <small>{[`${quantity(option.capability.capacity_t)} t por viagem`, option.capability.implement_name].filter(Boolean).join(' • ')}</small>}
        {trips > 0 && <small>{trips} {trips === 1 ? 'viagem' : 'viagens'} para {quantity(volume)} t</small>}
      </span>
    </label>
  }
  return <fieldset className="proposal-vehicles">
    <legend className="sr-only">Veículos da proposta</legend>
    {loading ? <p role="status">Carregando veículos…</p> : !options.length ? <p role="status">{requiredName ? `A transportadora ainda não declarou que trabalha com ${requiredName}. Atualize os tipos de veículo em Empresa antes de enviar a proposta.` : 'Nenhum veículo declarado. Cadastre a frota em Empresa; a proposta pode seguir sem essa informação.'}</p> : <>
      {fleet.length > 0 && <><h4>Da sua frota</h4><div className="proposal-vehicles__grid">{fleet.map(card)}</div></>}
      {declared.length > 0 && (fleet.length > 0
        ? <details><summary>Outros veículos que a transportadora opera ({declared.length})</summary><div className="proposal-vehicles__grid">{declared.map(card)}</div></details>
        : <div className="proposal-vehicles__grid">{declared.map(card)}</div>)}
    </>}
    {error && <p className="quote-field-error" role="alert">{error}</p>}
  </fieldset>
}
