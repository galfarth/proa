import { ApiError } from '../../services/api'
import { CurrencyField } from '../../components/forms/CurrencyField'
import type { MasterDataRecord } from '../master-data/types'
import { ActionReviewDialog } from '../safety/ActionReviewDialog'
import { useUnsavedChangesGuard } from '../safety/useUnsavedChangesGuard'
import { useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { Button } from '../../components/ui/Button'
import { errorMessage, request, useResource } from './api'
import type { Bid, Demand, Membership, Option } from './types'
import { Back, Field, Heading, State, Steps } from './ui'
import { dateLabel, money, quantity } from './format'
import './quotation.css'
import { useOrganization } from '../organization/useOrganization'
import { DemandCatalogFields, type CatalogForm } from './DemandCatalogFields'
type Form = CatalogForm & { required_implement_id: string; minimum_vehicle_capacity_t: string; maximum_axle_count: string; company_id: string; branch_id: string; origin: string; destination: string; product: string; packaging: string; volume: string; unit: string; loading_date: string; loading_end_date: string; delivery_information: string; vehicle_requirements: string; operational_notes: string; commercial_notes: string; target_value: string; payment_terms: string; adjustment: string; minimum_validity_days: string; deadline: string; quotation_mode: string; pricing_basis: string; procurement_type: string }
const empty: Form = { required_implement_id: '', minimum_vehicle_capacity_t: '', maximum_axle_count: '', origin_location_id: '', destination_location_id: '', product_id: '', packaging_id: '', unit_id: '', vehicle_type_id: '', route_id: '', company_id: '', branch_id: '', origin: '', destination: '', product: '', packaging: '', volume: '', unit: 't', loading_date: '', loading_end_date: '', delivery_information: '', vehicle_requirements: '', operational_notes: '', commercial_notes: '', target_value: '', payment_terms: '', adjustment: '', minimum_validity_days: '5', deadline: '', quotation_mode: 'SEALED', pricing_basis: 'TOTAL', procurement_type: 'SPOT' }
export function DemandWizard() {
  const org = useOrganization()
  const { id } = useParams()
  const existing = useResource<Demand>(id ? `/demands/${id}` : null)
  const draftBidId = existing.data?.bids.find(b => b.status === 'DRAFT')?.id
  const draftBid = useResource<Bid>(draftBidId ? `/bids/${draftBidId}` : null)
  const members = useResource<Membership[]>('/me/memberships')
  const carriers = useResource<Option[]>('/quotation/carriers')
  if (members.loading || carriers.loading || existing.loading || draftBid.loading) return <State loading />
  if (members.error || carriers.error || existing.error || draftBid.error) return <State error={members.error ?? carriers.error ?? existing.error ?? draftBid.error} retry={() => { members.reload(); carriers.reload(); existing.reload(); draftBid.reload() }} />
  if (org.loading) return <State loading />
  if (!org.activeCompany || !org.activeBranch) return <State>Selecione a empresa e a filial na barra superior para criar uma demanda.</State>
  if (existing.data && (existing.data.company_id !== org.activeCompany.id || existing.data.branch_id !== org.activeBranch.id)) return <State>Esta demanda pertence a outra empresa/filial. Selecione seu contexto na barra superior.</State>
  if (!members.data?.length) return <State>Seu perfil não tem empresa/filial ativa. Solicite a associação ao responsável.</State>
  return <Wizard key={`${id ?? 'new'}:${org.scopeKey}`} members={members.data} carriers={carriers.data ?? []} existing={existing.data} draftBid={draftBid.data} />
}
function Wizard({ members, carriers, existing, draftBid }: { members: Membership[]; carriers: Option[]; existing?: Demand; draftBid?: Bid }) {
  const navigate = useNavigate()
  const org = useOrganization()
  const [form, setForm] = useState<Form>(() => {
    const defaults = { ...empty, company_id: org.activeCompany?.id ?? members[0].company_id, branch_id: org.activeBranch?.id ?? '' }
    if (!existing) return defaults
    if (draftBid) { defaults.quotation_mode = draftBid.quotation_mode ?? 'SEALED'; defaults.pricing_basis = draftBid.pricing_basis ?? 'TOTAL'; defaults.procurement_type = draftBid.procurement_type ?? 'SPOT'; const date = new Date(draftBid.deadline); date.setMinutes(date.getMinutes() - date.getTimezoneOffset()); defaults.deadline = date.toISOString().slice(0, 16) }
    return Object.fromEntries(Object.entries(defaults).map(([key, fallback]) => [key, key in existing ? String(existing[key as keyof Demand] ?? '') : fallback])) as Form
  })
  const implementsData = useResource<{ items: { id: string; code: string; name: string }[] }>('/vehicle-implements')
  const vehicle = useResource<MasterDataRecord>(form.vehicle_type_id ? `/vehicle-types/${form.vehicle_type_id}` : null)
  const [review, setReview] = useState(false)
  const [step, setStep] = useState(existing?.status === 'DRAFT' ? 0 : existing ? 2 : 0)
  const [selected, setSelected] = useState<string[]>(draftBid?.carrier_company_ids ?? [])
  const guard = useUnsavedChangesGuard({ form, selected })
  const [search, setSearch] = useState('')
  const [savedId, setSavedId] = useState<string | undefined>(existing?.id)
  const [bidId, setBidId] = useState<string | undefined>(existing?.bids.find(b => b.status === 'DRAFT')?.id)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [fieldErrors, setFieldErrors] = useState<Record<string,string>>({})
  const locked = !!existing && existing.status !== 'DRAFT'
  const set = (key: keyof Form, value: string) => setForm(f => ({ ...f, [key]: value }))
  const field = (key: keyof Form, label: string, type = 'text', required = true) => <Field error={fieldErrors[key]} label={label} type={type} required={required} value={form[key]} onChange={e => set(key, e.target.value)} maxLength={type === 'text' ? 240 : undefined} min={type === 'number' ? key === 'minimum_validity_days' ? '1' : key === 'target_value' ? '0.01' : '0.001' : undefined} step={type === 'number' ? key === 'volume' ? '0.001' : key === 'minimum_validity_days' ? '1' : '0.01' : undefined} />
  async function save(publish: boolean) {
    if (busy) return
    setBusy(true); setError('')
    try {
      const { quotation_mode, pricing_basis, procurement_type, deadline, origin, destination, product, packaging, unit, ...fields } = form
      void origin; void destination; void product; void packaging; void unit
      const payload = { ...fields, required_implement_id: form.required_implement_id || null, minimum_vehicle_capacity_t: form.minimum_vehicle_capacity_t || null, maximum_axle_count: form.maximum_axle_count ? Number(form.maximum_axle_count) : null, vehicle_type_id: form.vehicle_type_id || null, route_id: form.route_id || null, quotation_model: 'CLOSED', target_value: form.target_value || null, minimum_validity_days: Number(form.minimum_validity_days) }
      let demandId = savedId
      if (!demandId) { const demand = await request<Demand>('/demands', payload); demandId = demand.id; setSavedId(demandId) }
      else if (!locked) { const { company_id, branch_id, quotation_model, ...editable } = payload; void company_id; void branch_id; void quotation_model; const changes = Object.fromEntries(Object.entries(editable).filter(([key, value]) => !existing || value !== existing[key as keyof Demand])); await request(`/demands/${demandId}`, changes, 'PATCH') }
      let currentBid = bidId
      if (publish && !currentBid) {
        if (!selected.length) { setError('Selecione ao menos uma transportadora. A demanda foi salva como rascunho.'); return }
        const bid = await request<Bid>(`/demands/${demandId}/bids`, { deadline: new Date(deadline).toISOString(), carrier_company_ids: selected, quotation_mode, pricing_basis, procurement_type, notes: '' }); currentBid = bid.id; setBidId(currentBid)
      }
      if (publish && currentBid) { await request(`/bids/${currentBid}`, { deadline: new Date(deadline).toISOString(), carrier_company_ids: selected, quotation_mode, pricing_basis, procurement_type, notes: draftBid?.notes ?? '' }, 'PATCH') }
      if (publish && currentBid) await request(`/bids/${currentBid}/publish`, {})
      guard.markSaved()
      navigate(`/app/demands/${demandId}`, { state: { success: publish ? 'Bid publicado. A oportunidade está disponível às transportadoras convidadas.' : 'Demanda salva como rascunho.' } })
    } catch (error) { setError(errorMessage(error)); setFieldErrors(error instanceof ApiError ? error.fieldErrors : {}) } finally { setBusy(false) }
  }
  return <section className="quote-page"><Heading title={step === 2 ? 'Publicar Bid' : existing ? 'Editar demanda' : 'Nova demanda'} subtitle={`Etapa ${step + 1} de 3 • ${['Dados da operação', 'Condições comerciais', 'Publicação do Bid'][step]}`}>{step === 2 && !locked ? <Button variant="outline" disabled={busy} onClick={() => setStep(1)}>Voltar</Button> : <Back to={savedId ? `/app/demands/${savedId}` : '/app/demands'} />}</Heading><Steps current={step} />
    <form onSubmit={e => { e.preventDefault(); setError(''); if (step < 2) setStep(s => s + 1); else setReview(true) }}>
      {step < 2 ? <div className="quote-panel quote-form"><h2>{step === 0 ? 'Informações da carga e da rota' : 'Regras da cotação'}</h2><p className="quote-muted">{step === 0 ? 'Preencha os dados necessários para uma cotação precisa.' : 'Defina as condições comerciais para receber propostas comparáveis.'}</p>
      {step === 0 ? <><div className="quote-grid"><div className="quote-field"><span>Empresa / filial</span><strong>{org.activeCompany?.name} / {org.activeBranch?.name}</strong></div><DemandCatalogFields form={form} setForm={setForm} />{field('volume', 'Volume total', 'number')}<div className="quote-pair">{field('loading_date', 'Carregamento — início', 'date')}<Field label="Carregamento — fim" type="date" required min={form.loading_date} value={form.loading_end_date} onChange={e => set('loading_end_date', e.target.value)} /></div>{field('operational_notes', 'Observações internas (opcional)', 'text', false)}</div><details className="quote-extra"><summary>Entrega e requisitos do veículo</summary><div className="quote-grid">{field('delivery_information', 'Informações de entrega', 'text', false)}<Field label="Implemento exigido"><select value={form.required_implement_id} onChange={e => set('required_implement_id', e.target.value)}><option value="">Sem exigência específica</option>{implementsData.data?.items.map(i => <option key={i.id} value={i.id}>{i.code} • {i.name}</option>)}</select></Field><Field label="Capacidade mínima por veículo (t)" type="number" min="0.001" step="0.001" value={form.minimum_vehicle_capacity_t} onChange={e => set('minimum_vehicle_capacity_t', e.target.value)} /><Field label="Limite operacional de eixos" type="number" min="1" max="30" value={form.maximum_axle_count} onChange={e => set('maximum_axle_count', e.target.value)} />{field('vehicle_requirements', 'Outras restrições — conferência manual', 'text', false)}</div></details></> : <><div className="quote-info"><strong>APOIO À DECISÃO</strong>Estimativa preditiva e piso ANTT serão disponibilizados em uma próxima fase. O valor-alvo só é exibido no modo Valor-alvo. Ranking exibe apenas a posição da própria proposta, sem valores concorrentes.</div><div className="quote-grid"><Field label="Modelo de cotação"><select aria-label="Modelo de cotação" value={form.quotation_mode} onChange={e => set('quotation_mode', e.target.value)}><option value="SEALED">Concorrência fechada</option><option value="TARGET">Valor-alvo</option><option value="RANKING">Ranking de preço</option></select></Field><Field label="Base de preço"><select aria-label="Base de preço" value={form.pricing_basis} onChange={e => set('pricing_basis', e.target.value)}><option value="TOTAL">Total</option><option value="PER_TON">Por tonelada</option><option value="PER_TRIP">Por viagem</option></select></Field><Field label="Tipo de contratação"><select aria-label="Tipo de contratação" value={form.procurement_type} onChange={e => set('procurement_type', e.target.value)}><option value="SPOT">Spot</option><option value="SCHEDULED_VOLUME">Volume programado</option><option value="PERIOD_CONTRACT">Contrato por período</option></select></Field><CurrencyField error={fieldErrors.target_value} label="Valor-alvo total (R$) — opcional" value={form.target_value} onChange={value => set('target_value', value)} />{field('deadline', 'Prazo para propostas (horário local)', 'datetime-local')}{field('minimum_validity_days', 'Validade mínima da proposta (dias)', 'number')}{field('payment_terms', 'Condição de pagamento')}{field('adjustment', 'Reajuste (opcional)', 'text', false)}</div><details className="quote-extra"><summary>Observações comerciais internas</summary>{field('commercial_notes', 'Observações', 'text', false)}</details></>}
      <footer className="quote-form-footer"><p>Preencha os campos obrigatórios para continuar.</p><div className="quote-actions"><Button variant="outline" onClick={() => step ? setStep(0) : navigate('/app/demands')}>{step ? 'Voltar' : 'Cancelar'}</Button><Button type="submit">Avançar</Button></div></footer></div> : <><div className="quote-split"><div className="quote-panel quote-form"><h2>Transportadoras disponíveis</h2><p className="quote-muted">Selecione as empresas que poderão visualizar e responder ao Bid.</p>{<><Field label="Buscar transportadora" type="search" placeholder="Buscar por nome" value={search} onChange={e => setSearch(e.target.value)} />{carriers.filter(c => c.name.toLocaleLowerCase().includes(search.toLocaleLowerCase())).map(c => <label className="quote-check" key={c.id}><input type="checkbox" checked={selected.includes(c.id)} onChange={e => setSelected(s => e.target.checked ? [...s, c.id] : s.filter(id => id !== c.id))} /><span><strong>{c.name}</strong><small>Empresa ativa • Convite para esta rodada</small></span></label>)}{!carriers.length && <State>Nenhuma transportadora ativa disponível.</State>}</>}{locked && field('deadline', 'Prazo da nova rodada (horário local)', 'datetime-local')}<p className="quote-caption">Os convites ficam disponíveis no PROA. Esta etapa não envia e-mails.</p></div><aside className="quote-panel quote-summary"><h2>Revisão do Bid</h2><dl className="quote-facts"><div><dt>Rota</dt><dd>{form.origin} → {form.destination}</dd></div><div><dt>Carga</dt><dd>{form.product} • {quantity(form.volume)} {form.unit}</dd></div><div><dt>Carregamento</dt><dd>{dateLabel(form.loading_date)} a {dateLabel(form.loading_end_date)}</dd></div><div><dt>Prazo de propostas</dt><dd>{form.deadline ? new Date(form.deadline).toLocaleString('pt-BR') : 'Não informado'}</dd></div><div><dt>Modelo</dt><dd>{form.quotation_mode}</dd></div><div><dt>Transportadoras selecionadas</dt><dd>{selected.length}</dd></div></dl><div className="quote-info">Após publicar, as transportadoras convidadas poderão enviar suas propostas.</div><div className="quote-actions">{!locked && <Button variant="outline" disabled={busy} onClick={() => void save(false)}>Salvar rascunho</Button>}<Button type="submit" disabled={busy || !selected.length}>{busy ? 'Salvando…' : 'Publicar Bid'}</Button></div></aside></div></>}
      {error && <p className="quote-error" role="alert">{error}</p>}
    </form>
    {review && <ActionReviewDialog title="Confirmar publicação" confirmLabel="Publicar Bid" onClose={() => setReview(false)} onConfirm={() => save(true)}><dl className="quote-facts">{[['Empresa / filial', `${org.activeCompany?.name} / ${org.activeBranch?.name}`], ['Origem', form.origin], ['Destino', form.destination], ['Produto', form.product], ['Embalagem', form.packaging], ['Volume', `${quantity(form.volume)} ${form.unit}`], ['Veículo', vehicle.data?.name || form.vehicle_requirements || 'Não informado'], ['Modalidade', ({ SEALED: 'Concorrência fechada', TARGET: 'Valor-alvo', RANKING: 'Ranking de preço' } as Record<string,string>)[form.quotation_mode]], ['Base de preço', ({ TOTAL: 'Total', PER_TON: 'Por tonelada', PER_TRIP: 'Por viagem' } as Record<string,string>)[form.pricing_basis]], ['Valor-alvo', form.target_value ? money(form.target_value) : 'Não informado'], ['Prazo', form.deadline ? new Date(form.deadline).toLocaleString('pt-BR') : 'Não informado']].map(([label,value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>{error && <p role="alert" className="quote-error">{error}</p>}</ActionReviewDialog>}
  </section>
}
