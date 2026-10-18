import { FleetCompatibility } from './FleetCompatibility'
import type { Compatibility } from './FleetCompatibility'
import type { Capability } from '../fleet/FleetPanel'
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
import { SearchableSelect } from '../master-data/SearchableSelect'
import { useOrganization } from '../organization/useOrganization'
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
  const [vehicleName, setVehicleName] = useState('')
  const [step, setStep] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [fieldErrors, setFieldErrors] = useState<Record<string,string>>({})
  const [form, setForm] = useState({ membership_id: members[0].id, carrier_branch_id: org.activeBranch?.id ?? '', freight_value: '', available_capacity: '', vehicle_type_id: '', validity_date: '', loading_availability: '', notes: '' })
  const [capabilityId, setCapabilityId] = useState(''), [acknowledged, setAcknowledged] = useState(false)
  const [assessment, setAssessment] = useState<Compatibility>()
  const fleet = useResource<{ items: Capability[] }>(`/companies/${org.activeCompany?.id}/fleet/capabilities`)
  const payload = () => ({ ...form, vehicle_type_id: form.vehicle_type_id || null, fleet_capability_id: capabilityId || null, compatibility_acknowledged: acknowledged })
  const guard = useUnsavedChangesGuard({ form, capabilityId, acknowledged })
  async function advance() {
    if (step > 0) { setStep(s => s + 1); return }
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
  return <section className="quote-page"><Heading title="Enviar proposta" subtitle={`${o.code} • ${o.demand.origin} → ${o.demand.destination}`}><Back to={`/carrier/opportunities/${o.id}`} /></Heading><Steps current={step} labels={['Condições da proposta', 'Revisão', 'Envio']} /><form className="quote-panel quote-form" onSubmit={e => { e.preventDefault(); if (step < 2) void advance(); else void submit() }}><h2>{['Condições comerciais', 'Revise sua proposta', 'Confirmar envio'][step]}</h2><p className="quote-muted">Informe as condições da sua transportadora para esta operação.</p><div className="quote-info"><strong>RESUMO DA OPORTUNIDADE</strong>{o.demand.product} • {quantity(o.demand.volume)} {o.demand.unit} • Pagamento: {o.demand.payment_terms}<br />Carregamento: {dateLabel(o.demand.loading_date)} a {dateLabel(o.demand.loading_end_date)} • Validade mínima: {o.demand.minimum_validity_days} dias</div>
    {step === 0 ? <div className="quote-grid"><Field label="Capacidade comercial da frota"><select value={capabilityId} onChange={e => { setCapabilityId(e.target.value); setAssessment(undefined); const c = fleet.data?.items.find(item => item.id === e.target.value); if(c) { setVehicleName(c.vehicle_type_name); setForm(f => ({...f, vehicle_type_id:c.vehicle_type_id})) } }}><option value="">Sem vínculo — conferência parcial</option>{fleet.data?.items.filter(c => c.is_active).map(c => <option key={c.id} value={c.id}>{c.vehicle_type_name} • {quantity(c.capacity_t)} t • {c.implement_name || 'Implemento não informado'}</option>)}</select></Field>{fleet.error && <State error={fleet.error} retry={fleet.reload} />}<CurrencyField error={fieldErrors.freight_value} label="Valor total do frete (R$)" required value={form.freight_value} onChange={value => setForm(f => ({ ...f, freight_value: value }))} />{field('available_capacity', `Capacidade disponível (${o.demand.unit})`, 'number')}<SearchableSelect resource="vehicle-types" label="Tipo de veículo (opcional)" value={form.vehicle_type_id} onChange={r => { setVehicleName(r?.name ?? ''); setForm(f => ({ ...f, vehicle_type_id: r?.id ?? '' })) }} />{field('validity_date', 'Validade da proposta', 'date')}{field('loading_availability', 'Disponibilidade para carregamento', 'date')}<div className="quote-field"><span>Empresa / filial</span><strong>{org.activeCompany?.name} / {org.activeBranch?.name}</strong></div>{field('notes', 'Observações (opcional)', 'text', true)}</div> : <><dl className="quote-facts"><div><dt>Oportunidade</dt><dd>{o.code} • {o.demand.origin} → {o.demand.destination}</dd></div>{o.demand.unit === 't' && Number(o.demand.volume) > 0 && <div><dt>Preço/t</dt><dd>{money(String(Number(form.freight_value) / Number(o.demand.volume)))}/t</dd></div>}<div><dt>Valor total</dt><dd>{money(form.freight_value)}</dd></div><div><dt>Capacidade</dt><dd>{quantity(form.available_capacity)} {o.demand.unit}</dd></div><div><dt>Veículo</dt><dd>{vehicleName || 'Não informado'}</dd></div><div><dt>Validade</dt><dd>{dateLabel(form.validity_date)}</dd></div><div><dt>Disponibilidade</dt><dd>{dateLabel(form.loading_availability)}</dd></div><div><dt>Empresa</dt><dd>{members.find(m => m.id === form.membership_id)?.company_name}</dd></div></dl>{form.notes && <p>{form.notes}</p>}{step === 2 && <div className="quote-info">Após o envio, a proposta ficará disponível ao Embarcador. É permitida uma proposta por empresa nesta rodada. Esta etapa não gera contrato.</div>}</>}
    <FleetCompatibility assessment={assessment} />
    {step > 0 && assessment?.requires_acknowledgment && <label><input type="checkbox" checked={acknowledged} onChange={e => setAcknowledged(e.target.checked)} /> Conferi as restrições não verificadas automaticamente e assumo sua validação operacional.</label>}
    {error && <p className="quote-error" role="alert">{error}</p>}<footer className="quote-form-footer"><p>Seus dados são preservados ao voltar entre as etapas.</p><div className="quote-actions"><Button variant="outline" disabled={busy} onClick={() => step ? setStep(s => s - 1) : navigate(`/carrier/opportunities/${o.id}`)}>Voltar</Button><Button type="submit" disabled={busy || (step > 0 && !!assessment?.requires_acknowledgment && !acknowledged)}>{busy ? 'Enviando…' : step < 2 ? 'Avançar' : 'Enviar proposta'}</Button></div></footer>
  </form></section>
}
