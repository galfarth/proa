import { useState, type ReactNode } from 'react'
import { useNavigate, useParams } from 'react-router'
import { CurrencyField } from '../../components/forms/CurrencyField'
import { MaterialField } from '../../components/forms/MaterialField'
import { Button } from '../../components/ui/Button'
import { ApiError } from '../../services/api'
import type { Capability } from '../fleet/FleetPanel'
import { useOrganization } from '../organization/useOrganization'
import { useUnsavedChangesGuard } from '../safety/useUnsavedChangesGuard'
import { FleetCompatibility, type Compatibility } from './FleetCompatibility'
import { DeadlineHint } from './OpportunityCards'
import { OperationPlaces } from './OperationPlaces'
import { ProposalFloor } from './ProposalFloor'
import { ProposalVehicles } from './ProposalVehicles'
import { errorMessage, request, useResource } from './api'
import { dateLabel, money, quantity } from './format'
import { pricingLabels, proposalTotal, type PricingBasis } from './proposalPricing'
import type { Membership, Opportunity } from './types'
import { Back, Field, Heading, State, Steps } from './ui'
import { vehicleOptions } from './vehicleOptions'
import './quotation.css'
import './proposal.css'

export function ProposalForm() {
  const org = useOrganization()
  const { id } = useParams()
  const opportunity = useResource<Opportunity>(`/opportunities/${id}`)
  const members = useResource<Membership[]>('/me/memberships')
  if (opportunity.loading || members.loading) return <State loading />
  if (opportunity.error || members.error) return <State error={opportunity.error ?? members.error} retry={() => { opportunity.reload(); members.reload() }} />
  if (!opportunity.data || opportunity.data.status !== 'OPEN') return <State>Esta oportunidade não está aberta para propostas.</State>
  const available = (members.data ?? []).filter(m => m.company_id === org.activeCompany?.id && !opportunity.data!.my_proposals.some(p => p.carrier_company_id === m.company_id))
  if (!org.activeCompany || !org.activeBranch) return <State>Selecione a empresa e a filial na barra superior.</State>
  if (!available.length) return <State>Suas empresas já enviaram proposta ou não possuem vínculo ativo.</State>
  return <Form key={org.scopeKey} opportunity={opportunity.data} members={available.filter(m => !m.branch_id || m.branch_id === org.activeBranch?.id)} />
}

/** Everything the carrier needs to price the operation, visible in every step. */
function OpportunitySummary({ opportunity: o }: { opportunity: Opportunity }) {
  const { demand } = o
  const facts: [string, ReactNode][] = [
    ['Produto', <>{demand.product}<small>{demand.packaging}</small></>],
    ['Período da proposta', `${dateLabel(o.publication_date)} a ${dateLabel(o.deadline)}`],
    ['Período de carregamento', `${dateLabel(demand.loading_date)} a ${dateLabel(demand.loading_end_date)}`],
    ['Pagamento', demand.payment_terms],
    ...(demand.distance_km ? [['Distância', `${quantity(demand.distance_km)} km`] as [string, ReactNode]] : []),
    ['Embarcador', demand.company_name],
    ...(demand.catalog_references?.vehicle_type_id ? [['Veículo exigido', demand.catalog_references.vehicle_type_id.name] as [string, ReactNode]] : []),
    ...(o.disclosed_target ? [['Valor-alvo do embarcador', money(o.disclosed_target)] as [string, ReactNode]] : []),
  ]
  const notes = [['Entrega', demand.delivery_information], ['Exigências do veículo', demand.vehicle_requirements], ['Observações do Bid', o.notes]].filter(([, text]) => text)
  return <section className="proposal-summary" aria-label="Resumo da oportunidade">
    <div className="proposal-summary__volume"><small>Quantidade</small><strong>{quantity(demand.volume)} {demand.unit}</strong></div>
    <div className="proposal-summary__main">
      <header><h2>{demand.origin} <span aria-hidden="true">→</span><span className="sr-only">para</span> {demand.destination}</h2><DeadlineHint deadline={o.deadline} /></header>
      <OperationPlaces demand={demand} />
      <dl>{facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
      {notes.map(([label, text]) => <p key={label}><strong>{label}:</strong> {text}</p>)}
    </div>
  </section>
}

function Form({ opportunity: o, members }: { opportunity: Opportunity; members: Membership[] }) {
  const navigate = useNavigate()
  const org = useOrganization()
  const { demand } = o
  const [step, setStep] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [form, setForm] = useState({ membership_id: members[0].id, carrier_branch_id: org.activeBranch?.id ?? '', freight_value: '', available_capacity: '', validity_date: '', loading_availability: demand.loading_date === demand.loading_end_date ? demand.loading_date : '', notes: '' })
  const [tripCount, setTripCount] = useState('')
  const [chosen, setChosen] = useState<string[]>()
  const [cargo, setCargo] = useState('')
  const [acknowledged, setAcknowledged] = useState(false)
  const [assessment, setAssessment] = useState<Compatibility>()
  const fleet = useResource<{ items: Capability[] }>(`/companies/${org.activeCompany?.id}/fleet/capabilities`)
  const company = useResource<{ vehicle_types: { id: string; name: string; is_active: boolean }[] }>(`/companies/${org.activeCompany?.id}`)

  const requiredVehicle = demand.catalog_references?.vehicle_type_id?.name
  const options = vehicleOptions(fleet.data?.items ?? [], company.data?.vehicle_types ?? [], demand.vehicle_type_id)
  // The vehicle required by the shipper is the only valid choice, so it starts selected.
  const selected = chosen ?? (demand.vehicle_type_id ? options.slice(0, 1).map(option => option.key) : [])
  const vehicles = selected.flatMap(key => options.find(option => option.key === key) ?? [])
  const main = vehicles[0]
  const vehicleNames = [...new Set(vehicles.map(option => option.name))].join(' + ')

  const basis = (o.pricing_basis ?? 'TOTAL') as PricingBasis
  const total = proposalTotal(basis, form.freight_value, demand.volume, tripCount)
  const payload = () => ({
    ...form, freight_value: total.toFixed(2), vehicle_type_id: main?.typeId ?? null, fleet_capability_id: main?.capability?.id ?? null,
    other_vehicle_type_ids: [...new Set(vehicles.map(option => option.typeId))].filter(id => id !== main?.typeId), compatibility_acknowledged: acknowledged,
  })
  const guard = useUnsavedChangesGuard({ form, tripCount, chosen, acknowledged })
  const set = (key: keyof typeof form, value: string) => { setForm(f => ({ ...f, [key]: value })); setFieldErrors(current => ({ ...current, [key]: '' })) }

  // Valid until the shipper's minimum at least, and no later than the day the Bid closes.
  const minimum = new Date(); minimum.setUTCDate(minimum.getUTCDate() + demand.minimum_validity_days)
  const validFrom = minimum.toISOString().slice(0, 10)
  const bidEnd = new Date(o.deadline).toLocaleDateString('en-CA')
  const validUntil = validFrom > bidEnd ? validFrom : bidEnd

  async function advance() {
    if (step > 0) { setStep(s => s + 1); return }
    if (total <= 0 && basis === 'PER_TRIP' && Number(tripCount) < 1) { setFieldErrors({ trip_count: 'Informe a quantidade prevista de viagens.' }); return }
    if (total <= 0) { setFieldErrors({ freight_value: 'Informe um valor válido para a base escolhida.' }); return }
    if (demand.vehicle_type_id && !main) { setFieldErrors({ vehicle_type_id: 'Selecione o veículo exigido pelo embarcador.' }); return }
    setBusy(true); setError(''); setAcknowledged(false)
    try {
      const result = await request<Compatibility>(`/opportunities/${o.id}/compatibility`, payload())
      setAssessment(result)
      if (result.status !== 'INCOMPATIBLE') setStep(1)
    } catch (e) { setError(errorMessage(e)) }
    finally { setBusy(false) }
  }
  async function submit() {
    if (busy) return
    setBusy(true); setError('')
    try { await request(`/opportunities/${o.id}/proposals`, payload()); guard.markSaved(); navigate('/carrier/proposals', { state: { success: 'Proposta enviada com sucesso.' } }) }
    catch (error) { setError(errorMessage(error)); setFieldErrors(error instanceof ApiError ? error.fieldErrors : {}) } finally { setBusy(false) }
  }

  const review: [string, ReactNode][] = [
    ['Valor total', money(String(total))],
    ['Base da proposta', { TOTAL: 'Valor total', PER_TON: `${money(form.freight_value)}/t`, PER_TRIP: `${money(form.freight_value)}/viagem × ${tripCount} viagens` }[basis]],
    ['Capacidade oferecida', `${quantity(form.available_capacity)} de ${quantity(demand.volume)} ${demand.unit}`],
    ['Veículos', vehicleNames || 'Não informado'],
    ['Proposta válida até', dateLabel(form.validity_date)],
    ['Disponível para carregar em', dateLabel(form.loading_availability)],
    ['Empresa / filial', `${members.find(m => m.id === form.membership_id)?.company_name} / ${org.activeBranch?.name}`],
  ]
  // A partial result without anything to confirm only says the fleet was not registered.
  const showAssessment = assessment && (assessment.status !== 'PARTIAL' || assessment.requires_acknowledgment)

  return <section className="quote-page"><Heading title="Enviar proposta" subtitle={`${o.code} • ${demand.company_name}`}><Back to={`/carrier/opportunities/${o.id}`} /></Heading>
    <Steps current={step} labels={['Condições da proposta', 'Revisão', 'Envio']} />
    <OpportunitySummary opportunity={o} />
    <form className="quote-panel quote-form proposal-form" onSubmit={e => { e.preventDefault(); if (step < 2) void advance(); else void submit() }}>
      <h2>{['Condições comerciais', 'Revise sua proposta', 'Confirmar envio'][step]}</h2>
      <div className="proposal-form__body"><div>
        {step === 0 ? <>
          <section className="proposal-section"><h3>Veículos</h3><p>{requiredVehicle ? `O embarcador exige ${requiredVehicle}.` : 'Marque um ou mais veículos que vão atender a operação. O primeiro marcado é a referência do contrato.'}</p>
            <ProposalVehicles options={options} selected={selected} loading={fleet.loading || company.loading} volume={demand.volume} unit={demand.unit} requiredName={requiredVehicle} error={fieldErrors.vehicle_type_id} onChange={keys => { setChosen(keys); setAssessment(undefined); setAcknowledged(false); setFieldErrors(current => ({ ...current, vehicle_type_id: '' })) }} />
            {(fleet.error || company.error) && <State error={fleet.error ?? company.error} retry={() => { fleet.reload(); company.reload() }} />}
          </section>
          <section className="proposal-section"><h3>Valor e capacidade</h3><div className="quote-grid">
            <CurrencyField error={fieldErrors.freight_value} label={pricingLabels[basis]} required value={form.freight_value} onChange={value => set('freight_value', value)} />
            {basis === 'PER_TRIP' && <Field error={fieldErrors.trip_count} label="Quantidade prevista de viagens" required type="number" min="1" step="1" value={tripCount} onChange={e => setTripCount(e.target.value)} />}
            <div><Field error={fieldErrors.available_capacity} label={`Capacidade disponível (${demand.unit})`} required type="number" min="0.001" step="0.001" value={form.available_capacity} onChange={e => set('available_capacity', e.target.value)} />
              {Number(form.available_capacity) !== Number(demand.volume) && <button type="button" className="proposal-fill" onClick={() => set('available_capacity', String(Number(demand.volume)))}>Atender tudo: {quantity(demand.volume)} {demand.unit}</button>}</div>
          </div></section>
          <section className="proposal-section"><h3>Prazos</h3><div className="quote-grid">
            <MaterialField className="quote-field" label="Validade da proposta" error={fieldErrors.validity_date} helper={validFrom === validUntil ? `Única data possível: ${dateLabel(validFrom)}` : `De ${dateLabel(validFrom)} a ${dateLabel(validUntil)}`}><input type="date" required min={validFrom} max={validUntil} value={form.validity_date} onChange={e => set('validity_date', e.target.value)} /></MaterialField>
            <MaterialField className="quote-field" label="Disponibilidade para carregamento" error={fieldErrors.loading_availability} helper={`De ${dateLabel(demand.loading_date)} a ${dateLabel(demand.loading_end_date)}`}><input type="date" required min={demand.loading_date} max={demand.loading_end_date} value={form.loading_availability} onChange={e => set('loading_availability', e.target.value)} /></MaterialField>
            <div className="proposal-wide"><Field label="Observações (opcional)" maxLength={4000} value={form.notes} onChange={e => set('notes', e.target.value)} /></div>
          </div></section>
        </> : <>
          <dl className="proposal-review">{review.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
          {form.notes && <p><strong>Observações:</strong> {form.notes}</p>}
          {step === 2 && <div className="quote-info">Após o envio, a proposta ficará disponível ao Embarcador. É permitida uma proposta por empresa nesta rodada. Esta etapa não gera contrato.</div>}
        </>}
        {showAssessment && <FleetCompatibility assessment={assessment} />}
        {step > 0 && assessment?.requires_acknowledgment && <label><input type="checkbox" checked={acknowledged} onChange={e => setAcknowledged(e.target.checked)} /> Conferi as restrições não verificadas automaticamente e assumo sua validação operacional.</label>}
        {error && <p className="quote-error" role="alert">{error}</p>}
      </div>
      <ProposalFloor opportunityId={o.id} demand={demand} vehicles={vehicles} total={total} cargo={cargo} onCargo={setCargo} /></div>
      <footer className="quote-form-footer"><p>Seus dados são preservados ao voltar entre as etapas.</p><div className="quote-actions"><Button variant="outline" disabled={busy} onClick={() => step ? setStep(s => s - 1) : navigate(`/carrier/opportunities/${o.id}`)}>Voltar</Button><Button type="submit" disabled={busy || (step > 0 && !!assessment?.requires_acknowledgment && !acknowledged)}>{busy ? 'Enviando…' : step < 2 ? 'Avançar' : 'Enviar proposta'}</Button></div></footer>
    </form></section>
}
