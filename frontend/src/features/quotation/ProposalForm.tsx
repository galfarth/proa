import type { Capability } from '../fleet/FleetPanel'
import { FleetCompatibility } from './FleetCompatibility'
import type { Compatibility } from './FleetCompatibility'
import { ApiError } from '../../services/api'
import { CurrencyField } from '../../components/forms/CurrencyField'
import { useUnsavedChangesGuard } from '../safety/useUnsavedChangesGuard'
import { useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { Button } from '../../components/ui/Button'
import { errorMessage, request, useResource } from './api'
import type { Membership, Opportunity } from './types'
import { Back, Field, Heading, State, Steps } from './ui'
import { dateLabel, money, quantity } from './format'
import './quotation.css'
import { useOrganization } from '../organization/useOrganization'
import { pricingLabels, proposalTotal, type PricingBasis } from './proposalPricing'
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
function Form({ opportunity: o, members }: { opportunity: Opportunity; members: Membership[] }) {
  const navigate = useNavigate()
  const org = useOrganization()
  const [manualVehicleName, setVehicleName] = useState('')
  const [vehicleEdited, setVehicleEdited] = useState(false)
  const [step, setStep] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [fieldErrors, setFieldErrors] = useState<Record<string,string>>({})
  const [storedForm, setForm] = useState({ membership_id: members[0].id, carrier_branch_id: org.activeBranch?.id ?? '', freight_value: '', available_capacity: '', vehicle_type_id: '', validity_date: '', loading_availability: '', notes: '' })
  const [tripCount, setTripCount] = useState('')
  const [acknowledged, setAcknowledged] = useState(false)
  const [capabilityId, setCapabilityId] = useState('')
  const fleet = useResource<{ items: Capability[] }>(`/companies/${org.activeCompany?.id}/fleet/capabilities`)
  const [assessment, setAssessment] = useState<Compatibility>()
  const company = useResource<{ vehicle_types: { id: string; name: string; is_active: boolean }[] }>(`/companies/${org.activeCompany?.id}`)
  const automaticVehicle = !vehicleEdited ? company.data?.vehicle_types?.find(item => item.id === o.demand.vehicle_type_id && item.is_active) : undefined
  const form = { ...storedForm, vehicle_type_id: storedForm.vehicle_type_id || automaticVehicle?.id || '' }
  const vehicleName = manualVehicleName || automaticVehicle?.name || ''
  const basis = (o.pricing_basis ?? 'TOTAL') as PricingBasis
  const total = proposalTotal(basis, form.freight_value, o.demand.volume, tripCount)
  const payload = () => ({ ...form, freight_value: total.toFixed(2), vehicle_type_id: form.vehicle_type_id || null, fleet_capability_id: capabilityId || null, compatibility_acknowledged: acknowledged })
  const guard = useUnsavedChangesGuard({ form, tripCount, capabilityId, acknowledged })
  async function advance() {
    if (step > 0) { setStep(s => s + 1); return }
    if (total <= 0) { setFieldErrors({ freight_value: 'Informe um valor válido para a base escolhida.' }); return }
    if (basis === 'PER_TRIP' && Number(tripCount) < 1) { setFieldErrors({ trip_count: 'Informe a quantidade prevista de viagens.' }); return }
    if (o.demand.vehicle_type_id && !form.vehicle_type_id) { setFieldErrors({ vehicle_type_id: 'Selecione um tipo de veículo declarado pela transportadora.' }); return }
    setBusy(true); setError(''); setAcknowledged(false)
    try {
      const result = await request<Compatibility>(`/opportunities/${o.id}/compatibility`, payload())
      setAssessment(result)
      if (result.status !== 'INCOMPATIBLE') setStep(1)
    } catch (e) { setError(errorMessage(e)) }
    finally { setBusy(false) }
  }
  const minValidity = new Date(); minValidity.setUTCDate(minValidity.getUTCDate() + o.demand.minimum_validity_days)
  const field = (key: keyof typeof form, label: string, type = 'text', optional = false) => <Field error={fieldErrors[key]} label={label} required={!optional} type={type} value={form[key]} onChange={e => setForm(f => ({ ...f, [key]: e.target.value }))} min={type === 'number' ? key === 'freight_value' ? '0.01' : '0.001' : key === 'validity_date' ? minValidity.toISOString().slice(0, 10) : key === 'loading_availability' ? o.demand.loading_date : undefined} max={key === 'loading_availability' ? o.demand.loading_end_date : undefined} step={type === 'number' ? key === 'freight_value' ? '0.01' : '0.001' : undefined} maxLength={key === 'notes' ? 4000 : 120} />
  async function submit() {
    if (busy) return
    setBusy(true); setError('')
    try { await request(`/opportunities/${o.id}/proposals`, payload()); guard.markSaved(); navigate('/carrier/proposals', { state: { success: 'Proposta enviada com sucesso.' } }) }
    catch (error) { setError(errorMessage(error)); setFieldErrors(error instanceof ApiError ? error.fieldErrors : {}) } finally { setBusy(false) }
  }
  return <section className="quote-page"><Heading title="Enviar proposta" subtitle={`${o.code} • ${o.demand.origin} → ${o.demand.destination}`}><Back to={`/carrier/opportunities/${o.id}`} /></Heading><Steps current={step} labels={['Condições da proposta', 'Revisão', 'Envio']} /><form className="quote-panel quote-form" onSubmit={e => { e.preventDefault(); if (step < 2) void advance(); else void submit() }}><h2>{['Condições comerciais', 'Revise sua proposta', 'Confirmar envio'][step]}</h2><p className="quote-muted">Informe as condições da sua transportadora para esta operação.</p><div className="quote-info"><strong>RESUMO DA OPORTUNIDADE</strong>{o.demand.product} • {quantity(o.demand.volume)} {o.demand.unit} • Pagamento: {o.demand.payment_terms}<br />Base definida pelo embarcador: {{ TOTAL: 'valor total', PER_TON: 'valor por tonelada', PER_TRIP: 'valor por viagem' }[basis]} • Carregamento: {dateLabel(o.demand.loading_date)} a {dateLabel(o.demand.loading_end_date)} • Validade mínima: {o.demand.minimum_validity_days} dias{o.demand.catalog_references?.vehicle_type_id && <><br />Veículo exigido: <strong>{o.demand.catalog_references.vehicle_type_id.name}</strong></>}</div>
    {step === 0 ? <><div className="quote-grid"><Field label="Capacidade comercial da frota"><select value={capabilityId} onChange={e => { setVehicleEdited(true); setCapabilityId(e.target.value); setAssessment(undefined); setAcknowledged(false); const capacity = fleet.data?.items.find(item => item.id === e.target.value); if (capacity) { setVehicleName(capacity.vehicle_type_name); setForm(f => ({ ...f, vehicle_type_id: capacity.vehicle_type_id })) } else if (!company.data?.vehicle_types?.some(item => item.id === form.vehicle_type_id && item.is_active)) { setVehicleName(''); setForm(f => ({ ...f, vehicle_type_id: '' })) } }}><option value="">Sem vínculo — conferência parcial</option>{fleet.data?.items.filter(item => item.is_active).map(item => <option key={item.id} value={item.id}>{item.vehicle_type_name} • {quantity(item.capacity_t)} t • {item.implement_name || 'Implemento não informado'}</option>)}</select></Field>{fleet.error && <State error={fleet.error} retry={fleet.reload} />}<Field label="Tipo de veículo da proposta"><select aria-label="Tipo de veículo da proposta" value={form.vehicle_type_id} onChange={e => { setVehicleEdited(true); const selected = company.data?.vehicle_types?.find(item => item.id === e.target.value); setCapabilityId(''); setAcknowledged(false); setVehicleName(selected?.name ?? ''); setForm(f => ({ ...f, vehicle_type_id: e.target.value })); setAssessment(undefined) }}><option value="">Selecione entre os tipos declarados pela transportadora</option>{capabilityId && form.vehicle_type_id && !company.data?.vehicle_types?.some(item => item.id === form.vehicle_type_id) && <option value={form.vehicle_type_id}>{vehicleName} • capacidade cadastrada</option>}{company.data?.vehicle_types?.filter(item => item.is_active).map(item => <option key={item.id} value={item.id}>{item.name}{o.demand.vehicle_type_id && item.id !== o.demand.vehicle_type_id ? ' • diferente do solicitado' : ''}</option>)}</select>{company.error && <small role="alert">Não foi possível carregar os tipos de veículo da transportadora.</small>}{o.demand.catalog_references?.vehicle_type_id && !company.loading && !company.data?.vehicle_types?.some(item => item.is_active && item.id === o.demand.vehicle_type_id) && <small role="status">A transportadora ainda não declarou que trabalha com {o.demand.catalog_references.vehicle_type_id.name}. Atualize os tipos de veículo em Empresa antes de enviar a proposta.</small>}</Field><CurrencyField error={fieldErrors.freight_value} label={pricingLabels[basis]} required value={form.freight_value} onChange={value => { setForm(f => ({ ...f, freight_value: value })); setFieldErrors(current => ({ ...current, freight_value: '' })) }} />{basis === 'PER_TRIP' && <Field error={fieldErrors.trip_count} label="Quantidade prevista de viagens" required type="number" min="1" step="1" value={tripCount} onChange={e => setTripCount(e.target.value)} />}{field('available_capacity', `Capacidade disponível (${o.demand.unit})`, 'number')}{field('validity_date', 'Validade da proposta', 'date')}{field('loading_availability', 'Disponibilidade para carregamento', 'date')}<div className="quote-field"><span>Empresa / filial</span><strong>{org.activeCompany?.name} / {org.activeBranch?.name}</strong></div>{field('notes', 'Observações (opcional)', 'text', true)}</div>{total > 0 && <div className="quote-info" role="status"><strong>MEMÓRIA DO VALOR</strong>{basis === 'PER_TON' ? `${money(form.freight_value)}/t × ${quantity(o.demand.volume)} t` : basis === 'PER_TRIP' ? `${money(form.freight_value)}/viagem × ${tripCount || '0'} viagens` : 'Valor total informado'} = <strong>{money(String(total))}</strong></div>}</> : <><dl className="quote-facts"><div><dt>Oportunidade</dt><dd>{o.code} • {o.demand.origin} → {o.demand.destination}</dd></div><div><dt>Base da proposta</dt><dd>{{ TOTAL: 'Valor total', PER_TON: `${money(form.freight_value)}/t`, PER_TRIP: `${money(form.freight_value)}/viagem × ${tripCount} viagens` }[basis]}</dd></div><div><dt>Valor total calculado</dt><dd>{money(String(total))}</dd></div><div><dt>Capacidade</dt><dd>{quantity(form.available_capacity)} {o.demand.unit}</dd></div><div><dt>Veículo</dt><dd>{vehicleName || 'Não informado'}</dd></div><div><dt>Validade</dt><dd>{dateLabel(form.validity_date)}</dd></div><div><dt>Disponibilidade</dt><dd>{dateLabel(form.loading_availability)}</dd></div><div><dt>Empresa</dt><dd>{members.find(m => m.id === form.membership_id)?.company_name}</dd></div></dl>{form.notes && <p>{form.notes}</p>}{step === 2 && <div className="quote-info">Após o envio, a proposta ficará disponível ao Embarcador. É permitida uma proposta por empresa nesta rodada. Esta etapa não gera contrato.</div>}</>}
    <FleetCompatibility assessment={assessment} />
    {step > 0 && assessment?.requires_acknowledgment && <label><input type="checkbox" checked={acknowledged} onChange={e => setAcknowledged(e.target.checked)} /> Conferi as restrições não verificadas automaticamente e assumo sua validação operacional.</label>}
    {error && <p className="quote-error" role="alert">{error}</p>}<footer className="quote-form-footer"><p>Seus dados são preservados ao voltar entre as etapas.</p><div className="quote-actions"><Button variant="outline" disabled={busy} onClick={() => step ? setStep(s => s - 1) : navigate(`/carrier/opportunities/${o.id}`)}>Voltar</Button><Button type="submit" disabled={busy || (step > 0 && !!assessment?.requires_acknowledgment && !acknowledged)}>{busy ? 'Enviando…' : step < 2 ? 'Avançar' : 'Enviar proposta'}</Button></div></footer>
  </form></section>
}
