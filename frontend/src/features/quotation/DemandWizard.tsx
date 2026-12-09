import { ApiError } from '../../services/api'
import { payloadError, payloadHint, payloadRange } from './payloadRange'
import { CurrencyField } from '../../components/forms/CurrencyField'
import type { MasterDataRecord } from '../master-data/types'
import { ActionReviewDialog } from '../safety/ActionReviewDialog'
import { useUnsavedChangesGuard } from '../safety/useUnsavedChangesGuard'
import { useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { Button } from '../../components/ui/Button'
import { errorMessage, request, useResource } from './api'
import type { Bid, Demand, Membership, Option } from './types'
import { Back, Field, Heading, State, Steps } from './ui'
import { dateLabel, money, quantity } from './format'
import './quotation.css'
import './demand-wizard.css'
import { useOrganization } from '../organization/useOrganization'
import { DemandCatalogFields, type CatalogForm } from './DemandCatalogFields'
import { AnttReference } from './AnttReference'
import { VehiclePicker } from './VehiclePicker'
type Form = CatalogForm & { required_implement_id: string; minimum_vehicle_capacity_t: string; maximum_axle_count: string; company_id: string; branch_id: string; origin: string; destination: string; product: string; packaging: string; volume: string; unit: string; loading_date: string; loading_end_date: string; delivery_information: string; vehicle_requirements: string; operational_notes: string; commercial_notes: string; target_value: string; payment_terms: string; adjustment: string; minimum_validity_days: string; deadline: string; quotation_mode: string; pricing_basis: string; procurement_type: string }
const empty: Form = { required_implement_id: '', minimum_vehicle_capacity_t: '', maximum_axle_count: '', origin_location_id: '', destination_location_id: '', product_id: '', packaging_id: '', unit_id: '', vehicle_type_id: '', route_id: '', distance_km: '', company_id: '', branch_id: '', origin: '', destination: '', product: '', packaging: '', volume: '', unit: 't', loading_date: '', loading_end_date: '', delivery_information: '', vehicle_requirements: '', operational_notes: '', commercial_notes: '', target_value: '', payment_terms: '', adjustment: '', minimum_validity_days: '5', deadline: '', quotation_mode: 'SEALED', pricing_basis: 'TOTAL', procurement_type: 'SPOT' }
/** Field key -> accessible name of its control, used to list and focus pending fields. */
const fieldNames: Record<string, string> = { product_id: 'Produto', origin_location_id: 'Origem', destination_location_id: 'Destino', distance_km: 'Distância (km)', packaging_id: 'Embalagem compatível', unit_id: 'Unidade', volume: 'Volume total', loading_date: 'Carregamento — início', loading_end_date: 'Carregamento — fim', deadline: 'Prazo para propostas', payment_terms: 'Condição de pagamento', minimum_validity_days: 'Validade mínima da proposta (dias)', minimum_vehicle_capacity_t: 'Capacidade mínima por veículo (t)', target_value: 'Valor-alvo total (R$) — opcional', carriers: 'Transportadoras' }

const CARRIER_PAGE = 30

/** "A, B, C e mais 12" for long carrier lists in summaries. */
function carrierSummary(names: string[], shown = 3) {
  if (names.length <= shown) return names.join(', ')
  return `${names.slice(0, shown).join(', ')} e mais ${names.length - shown}`
}

/** Whether a local date-time is still ahead (read when the step is validated). */
function isFuture(value: string) { return new Date(value).getTime() > Date.now() }

function focusField(key: string) {
  const form = document.querySelector<HTMLFormElement>('form.quote-wizard-form')
  const name = fieldNames[key]
  const target = key === 'carriers' ? form?.querySelector<HTMLElement>('.quote-check input')
    : key === 'deadline' ? form?.querySelector<HTMLElement>('input[aria-label^="Prazo"]')
      : name ? form?.querySelector<HTMLElement>(`[aria-label="${name}"]`) : null
  // A field inside a collapsed block (e.g. vehicle capacity) is shown first.
  const block = target?.closest('details')
  if (block) block.open = true
  target?.scrollIntoView({ block: 'center', behavior: 'smooth' })
  target?.focus({ preventScroll: true })
}

function PendingFields({ errors }: { errors: Record<string, string> }) {
  const keys = Object.keys(errors)
  if (!keys.length) return null
  return <div className="quote-pending" role="alert">
    <strong>{keys.length === 1 ? 'Falta 1 campo para continuar' : `Faltam ${keys.length} campos para continuar`}</strong>
    <ul>{keys.map(key => <li key={key}><button type="button" onClick={() => focusField(key)}>{(fieldNames[key] ?? key).replace(' — opcional', '')}</button></li>)}</ul>
  </div>
}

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
    return Object.fromEntries(Object.entries(defaults).map(([key, fallback]) => [key, key === 'distance_km' && existing.distance_km ? String(Number(existing.distance_km)) : key in existing ? String(existing[key as keyof Demand] ?? '') : fallback])) as Form
  })
  const implementsData = useResource<{ items: { id: string; code: string; name: string }[] }>('/vehicle-implements')
  const vehicle = useResource<MasterDataRecord>(form.vehicle_type_id ? `/vehicle-types/${form.vehicle_type_id}` : null)
  const capacityRange = payloadRange(vehicle.data)
  const [review, setReview] = useState(false)
  const [step, setStep] = useState(existing?.status === 'DRAFT' ? 0 : existing ? 2 : 0)
  const [selected, setSelected] = useState<string[]>(draftBid?.carrier_company_ids ?? [])
  const guard = useUnsavedChangesGuard({ form, selected })
  const [search, setSearch] = useState('')
  const [limit, setLimit] = useState(CARRIER_PAGE)
  const [savedId, setSavedId] = useState<string | undefined>(existing?.id)
  const [bidId, setBidId] = useState<string | undefined>(existing?.bids.find(b => b.status === 'DRAFT')?.id)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [fieldErrors, setFieldErrors] = useState<Record<string,string>>({})
  const formRef = useRef<HTMLFormElement>(null)
  const locked = !!existing && existing.status !== 'DRAFT'
  const set = (key: keyof Form, value: string) => { setForm(f => ({ ...f, [key]: value })); setFieldErrors(current => { const next = { ...current }; delete next[key]; return next }) }
  const field = (key: keyof Form, label: string, type = 'text', required = true) => <Field error={fieldErrors[key]} label={label} type={type} lang={type.includes('date') ? 'pt-BR' : undefined} aria-label={label} required={required} value={form[key]} onChange={e => set(key, e.target.value)} maxLength={type === 'text' ? 240 : undefined} max={key === 'deadline' && form.loading_date ? `${form.loading_date}T23:59` : undefined} min={type === 'number' ? key === 'minimum_validity_days' ? '1' : key === 'target_value' ? '0.01' : '0.001' : undefined} step={type === 'number' ? key === 'volume' ? '0.001' : key === 'minimum_validity_days' ? '1' : '0.01' : undefined} />
  function validateStep(currentStep: number) {
    const next: Record<string, string> = {}
    if (currentStep === 0) {
      for (const [key, label] of [['product_id', 'Selecione um produto cadastrado.'], ['origin_location_id', 'Selecione uma origem cadastrada.'], ['destination_location_id', 'Selecione um destino cadastrado.'], ['packaging_id', 'Selecione a embalagem ou tipo de carga.'], ['unit_id', 'Selecione a unidade de medida.']] as const) if (!form[key]) next[key] = label
      if (!(Number(form.distance_km) > 0)) next.distance_km = 'Informe a distância da origem até o destino.'
      if (!form.volume || !Number.isFinite(Number(form.volume)) || Number(form.volume) <= 0) next.volume = 'Informe um volume maior que zero.'
      if (!form.loading_date) next.loading_date = 'Informe o início da janela de carregamento.'
      if (!form.loading_end_date) next.loading_end_date = 'Informe o fim da janela de carregamento.'
      else if (form.loading_date && form.loading_end_date < form.loading_date) next.loading_end_date = 'O fim deve ser igual ou posterior ao início.'
      const capacity = payloadError(form.minimum_vehicle_capacity_t, capacityRange)
      if (capacity) next.minimum_vehicle_capacity_t = capacity
    }
    if (currentStep === 1) {
      if (!form.deadline) next.deadline = 'Informe até quando as transportadoras podem enviar propostas.'
      else if (!isFuture(form.deadline)) next.deadline = 'Escolha um prazo futuro.'
      else if (form.loading_date && form.deadline.slice(0, 10) > form.loading_date) next.deadline = `O prazo deve ser até o início do carregamento (${dateLabel(form.loading_date)}).`
      if (!form.payment_terms.trim()) next.payment_terms = 'Informe a condição de pagamento.'
      const days = Number(form.minimum_validity_days)
      if (!Number.isInteger(days) || days < 1 || days > 365) next.minimum_validity_days = 'Informe um prazo entre 1 e 365 dias.'
      if (form.target_value && (!Number.isFinite(Number(form.target_value)) || Number(form.target_value) <= 0)) next.target_value = 'O valor-alvo deve ser maior que zero.'
    }
    if (currentStep === 2 && selected.length === 0) next.carriers = 'Selecione pelo menos uma transportadora para receber esta cotação.'
    if (currentStep === 2 && locked && (!form.deadline || !isFuture(form.deadline) || (form.loading_date && form.deadline.slice(0, 10) > form.loading_date))) next.deadline = `Informe um prazo futuro, até o início do carregamento (${dateLabel(form.loading_date)}).`
    setFieldErrors(next)
    if (Object.keys(next).length) {
      requestAnimationFrame(() => focusField(Object.keys(next)[0]))
      return false
    }
    return true
  }
  async function save(publish: boolean) {
    if (busy) return
    setBusy(true); setError('')
    try {
      const { quotation_mode, pricing_basis, procurement_type, deadline, origin, destination, product, packaging, unit, ...fields } = form
      void origin; void destination; void product; void packaging; void unit
      const payload = { ...fields, required_implement_id: form.required_implement_id || null, minimum_vehicle_capacity_t: form.minimum_vehicle_capacity_t || null, maximum_axle_count: form.maximum_axle_count ? Number(form.maximum_axle_count) : null, vehicle_type_id: form.vehicle_type_id || null, route_id: form.route_id || null, distance_km: form.distance_km || null, quotation_model: 'CLOSED', target_value: form.target_value || null, minimum_validity_days: Number(form.minimum_validity_days) }
      let demandId = savedId
      if (!demandId) { const demand = await request<Demand>('/demands', payload); demandId = demand.id; setSavedId(demandId) }
      else if (!locked) { const { company_id, branch_id, quotation_model, ...editable } = payload; void company_id; void branch_id; void quotation_model; const changes = Object.fromEntries(Object.entries(editable).filter(([key, value]) => !existing || value !== existing[key as keyof Demand])); await request(`/demands/${demandId}`, changes, 'PATCH') }
      let currentBid = bidId
      if ((publish || step === 2) && !currentBid) {
        if (!selected.length) { setError('Selecione ao menos uma transportadora. A demanda foi salva como rascunho.'); return }
        const bid = await request<Bid>(`/demands/${demandId}/bids`, { deadline: new Date(deadline).toISOString(), carrier_company_ids: selected, quotation_mode, pricing_basis, procurement_type, notes: '' }); currentBid = bid.id; setBidId(currentBid)
      }
      if ((publish || step === 2) && currentBid) { await request(`/bids/${currentBid}`, { deadline: new Date(deadline).toISOString(), carrier_company_ids: selected, quotation_mode, pricing_basis, procurement_type, notes: draftBid?.notes ?? '' }, 'PATCH') }
      if (publish && currentBid) await request(`/bids/${currentBid}/publish`, {})
      guard.markSaved()
      navigate(`/app/demands/${demandId}`, { state: { success: publish ? 'Bid publicado. A oportunidade está disponível às transportadoras convidadas.' : 'Bid salvo como rascunho. Você pode revisar e publicar depois.' } })
    } catch (error) { setError(errorMessage(error)); const fields = error instanceof ApiError ? error.fieldErrors : {}; setFieldErrors(fields); if (fields.minimum_vehicle_capacity_t) { setStep(0); requestAnimationFrame(() => focusField('minimum_vehicle_capacity_t')) } } finally { setBusy(false) }
  }
  // Catalog pickers fill the form directly: a filled one leaves the summary at once.
  const pending = Object.fromEntries(Object.entries(fieldErrors).filter(([key]) => !(['product_id', 'origin_location_id', 'destination_location_id', 'packaging_id', 'unit_id'].includes(key) && form[key as keyof Form])))
  return <section className="quote-page"><Heading title={existing ? 'Editar demanda' : 'Nova demanda'} subtitle={`Etapa ${step + 1} de 3 · ${['Operação', 'Condições comerciais', 'Transportadoras'][step]}`}>{step > 0 && !locked ? <Button variant="outline" disabled={busy} onClick={() => setStep(step - 1)}>Etapa anterior</Button> : <Back to={savedId ? `/app/demands/${savedId}` : '/app/demands'} />}</Heading><Steps current={step} onChange={next => { setFieldErrors({}); setError(''); setStep(next) }} />
    <form ref={formRef} className="quote-wizard-form" noValidate onSubmit={e => { e.preventDefault(); setError(''); if (!validateStep(step)) return; if (step < 2) setStep(s => s + 1); else setReview(true) }}>
      {step < 2 ? <div className="quote-panel quote-form"><h2>{step === 0 ? 'Informações da carga e da rota' : 'Condições da cotação'}</h2><p className="quote-muted">{step === 0 ? 'Esses dados alimentam a cotação e ajudam as transportadoras a avaliar a operação. Campos com * são obrigatórios.' : 'Defina prazo, preço e pagamento. Você poderá revisar tudo antes de publicar.'}</p><PendingFields errors={pending} />
      {step === 0 ? <><p className="demand-context">Empresa / filial: <strong>{org.activeCompany?.name} / {org.activeBranch?.name}</strong></p><section className="demand-section" aria-labelledby="demand-route"><header><span aria-hidden="true">1</span><div><h3 id="demand-route">Rota</h3><p>De onde a carga sai e para onde vai. Escolha o tipo do local para filtrar a lista.</p></div></header><div className="quote-grid"><DemandCatalogFields section="route" form={form} setForm={setForm} errors={fieldErrors}>{field('distance_km', 'Distância (km)', 'number')}</DemandCatalogFields></div></section><section className="demand-section" aria-labelledby="demand-cargo"><header><span aria-hidden="true">2</span><div><h3 id="demand-cargo">Carga</h3><p>O produto sugere a unidade e as embalagens compatíveis.</p></div></header><div className="quote-grid"><DemandCatalogFields section="cargo" form={form} setForm={setForm} errors={fieldErrors} />{field('volume', 'Volume total', 'number')}</div></section><section className="demand-section" aria-labelledby="demand-window"><header><span aria-hidden="true">3</span><div><h3 id="demand-window">Janela e veículo</h3><p>Quando a carga pode ser coletada e qual veículo a operação aceita.</p></div></header><div className="quote-grid"><div className="quote-pair">{field('loading_date', 'Carregamento — início', 'date')}<Field error={fieldErrors.loading_end_date} label="Carregamento — fim" aria-label="Carregamento — fim" lang="pt-BR" type="date" required min={form.loading_date} value={form.loading_end_date} onChange={e => set('loading_end_date', e.target.value)} /></div>{field('operational_notes', 'Observações internas (opcional)', 'text', false)}</div><VehiclePicker value={form.vehicle_type_id} onChange={id => set('vehicle_type_id', id)} /><details className="quote-extra"><summary>Mais requisitos do veículo e da entrega</summary><div className="quote-grid">{field('delivery_information', 'Informações de entrega', 'text', false)}<Field label="Implemento exigido"><select value={form.required_implement_id} onChange={e => set('required_implement_id', e.target.value)}><option value="">Sem exigência específica</option>{implementsData.data?.items.map(i => <option key={i.id} value={i.id}>{i.code} • {i.name}</option>)}</select></Field><Field error={fieldErrors.minimum_vehicle_capacity_t} helper={payloadHint(capacityRange)} label="Capacidade mínima por veículo (t)" aria-label="Capacidade mínima por veículo (t)" type="number" min={capacityRange?.min ?? 1} max={capacityRange?.max} step="0.001" value={form.minimum_vehicle_capacity_t} onChange={e => set('minimum_vehicle_capacity_t', e.target.value)} /><Field label="Limite operacional de eixos" type="number" min="1" max="30" value={form.maximum_axle_count} onChange={e => set('maximum_axle_count', e.target.value)} />{field('vehicle_requirements', 'Outras restrições — conferência manual', 'text', false)}</div></details></section></> : <><div className="quote-info"><strong>COMO A COTAÇÃO FUNCIONA</strong><span>As transportadoras veem somente a própria proposta. Valor-alvo é opcional; no modo Ranking, cada participante consulta apenas sua posição.</span></div><div className="demand-conditions"><div className="quote-grid"><Field label="Modelo de cotação"><select aria-label="Modelo de cotação" value={form.quotation_mode} onChange={e => set('quotation_mode', e.target.value)}><option value="SEALED">Concorrência fechada</option><option value="TARGET">Valor-alvo</option><option value="RANKING">Ranking de preço</option></select></Field><Field label="Base de preço"><select aria-label="Base de preço" value={form.pricing_basis} onChange={e => set('pricing_basis', e.target.value)}><option value="TOTAL">Total</option><option value="PER_TON">Por tonelada</option><option value="PER_TRIP">Por viagem</option></select></Field><Field label="Tipo de contratação"><select aria-label="Tipo de contratação" value={form.procurement_type} onChange={e => set('procurement_type', e.target.value)}><option value="SPOT">Spot</option><option value="SCHEDULED_VOLUME">Volume programado</option><option value="PERIOD_CONTRACT">Contrato por período</option></select></Field><CurrencyField error={fieldErrors.target_value} label="Valor-alvo total (R$) — opcional" value={form.target_value} onChange={value => set('target_value', value)} />{field('deadline', 'Prazo para propostas (horário local)', 'datetime-local')}{field('minimum_validity_days', 'Validade mínima da proposta (dias)', 'number')}<Field error={fieldErrors.payment_terms} label="Condição de pagamento" required><select aria-label="Condição de pagamento" value={form.payment_terms} onChange={e => set('payment_terms', e.target.value)}><option value="">Selecione</option><option value="À vista">À vista</option><option value="PIX antecipado">PIX antecipado</option><option value="7 dias após entrega">7 dias após entrega</option><option value="14 dias após entrega">14 dias após entrega</option><option value="21 dias após entrega">21 dias após entrega</option><option value="28 dias após entrega">28 dias após entrega</option><option value="30 dias após entrega">30 dias após entrega</option><option value="45 dias após entrega">45 dias após entrega</option><option value="60 dias após entrega">60 dias após entrega</option></select></Field>{field('adjustment', 'Reajuste (opcional)', 'text', false)}</div><AnttReference form={form} /></div><details className="quote-extra"><summary>Observações comerciais internas</summary>{field('commercial_notes', 'Observações', 'text', false)}</details></>}
      <footer className="quote-form-footer"><p>{Object.keys(fieldErrors).length ? 'Revise os campos indicados para continuar.' : 'Você poderá voltar e ajustar estes dados antes de publicar.'}</p><div className="quote-actions"><Button variant="outline" disabled={busy} onClick={() => step ? setStep(step - 1) : navigate('/app/demands')}>{step ? 'Voltar' : 'Cancelar'}</Button><Button type="submit" disabled={busy}>{busy ? 'Salvando…' : step === 0 ? 'Continuar para condições' : 'Escolher transportadoras'}</Button></div></footer></div> : <><div className="quote-split"><div className="quote-panel quote-form"><h2>Escolha quem receberá a cotação</h2><p className="quote-muted">As transportadoras selecionadas poderão visualizar esta oportunidade e enviar uma proposta.</p><PendingFields errors={pending} /><Field label="Buscar transportadora" type="search" placeholder="Nome da transportadora" value={search} onChange={e => { setSearch(e.target.value); setLimit(CARRIER_PAGE) }} />{(() => { const visible = carriers.filter(c => c.name.toLocaleLowerCase().includes(search.toLocaleLowerCase())); return <><div className="quote-carrier-toolbar"><span>{selected.length} selecionada{selected.length === 1 ? '' : 's'} de {carriers.length}</span>{visible.length > 0 && <button type="button" onClick={() => setSelected(current => visible.every(c => current.includes(c.id)) ? current.filter(id => !visible.some(c => c.id === id)) : [...new Set([...current, ...visible.map(c => c.id)])])}>{visible.every(c => selected.includes(c.id)) ? 'Desmarcar resultados' : 'Selecionar resultados'}</button>}</div>{selected.length > 0 && <div className="demand-chosen" aria-label="Transportadoras selecionadas">{carriers.filter(c => selected.includes(c.id)).slice(0, 8).map(c => <button type="button" key={c.id} aria-label={`Remover ${c.name}`} onClick={() => setSelected(s => s.filter(id => id !== c.id))}>{c.name}<span aria-hidden="true">×</span></button>)}{selected.length > 8 && <span>+{selected.length - 8}</span>}</div>}{visible.slice(0, limit).map(c => <label className="quote-check" key={c.id}><input type="checkbox" aria-label={c.name} checked={selected.includes(c.id)} onChange={e => setSelected(s => e.target.checked ? [...s, c.id] : s.filter(id => id !== c.id))} /><span><strong>{c.name}</strong><small>Empresa ativa • Convite para esta rodada</small></span></label>)}{visible.length > limit && <button type="button" className="demand-more" onClick={() => setLimit(current => current + CARRIER_PAGE)}>Mostrar mais {Math.min(CARRIER_PAGE, visible.length - limit)} de {visible.length - limit} restantes</button>}{!carriers.length ? <State>Nenhuma transportadora ativa disponível.</State> : visible.length === 0 ? <div className="quote-no-carriers" role="status">Nenhuma transportadora corresponde à busca. Tente outro nome.</div> : null}</> })()}{fieldErrors.carriers && selected.length === 0 && <p className="quote-inline-error" role="alert">{fieldErrors.carriers}</p>}{locked && field('deadline', 'Prazo da nova rodada (horário local)', 'datetime-local')}<p className="quote-caption">A publicação disponibiliza o Bid no PROA para as empresas escolhidas. O PROA não envia e-mail por esta etapa.</p><div className="quote-carrier-footer"><Button variant="outline" disabled={busy} onClick={() => setStep(1)}>Voltar às condições</Button>{!locked && <Button variant="outline" disabled={busy} onClick={() => { if (validateStep(2)) void save(false) }}>Salvar cotação como rascunho</Button>}<Button type="submit" disabled={busy}>{busy ? 'Preparando…' : 'Revisar e publicar'}</Button></div></div><aside className="quote-panel quote-summary"><h2>Revise antes de publicar</h2><dl className="quote-facts"><div><dt>Rota</dt><dd>{form.origin || 'Origem pendente'} → {form.destination || 'Destino pendente'}</dd></div><div><dt>Carga</dt><dd>{form.product || 'Produto pendente'} • {quantity(form.volume)} {form.unit}</dd></div><div><dt>Veículo</dt><dd>{vehicle.data?.name || 'Sem preferência'}</dd></div><div><dt>Carregamento</dt><dd>{dateLabel(form.loading_date)} a {dateLabel(form.loading_end_date)}</dd></div><div><dt>Prazo de propostas</dt><dd>{form.deadline ? new Date(form.deadline).toLocaleString('pt-BR') : 'Não informado'}</dd></div><div><dt>Modelo / base</dt><dd>{({ SEALED: 'Concorrência fechada', TARGET: 'Valor-alvo', RANKING: 'Ranking' } as Record<string,string>)[form.quotation_mode]} • {({ TOTAL: 'Total', PER_TON: 'Por tonelada', PER_TRIP: 'Por viagem' } as Record<string,string>)[form.pricing_basis]}</dd></div><div><dt>Transportadoras</dt><dd>{selected.length ? `${selected.length} selecionada${selected.length === 1 ? '' : 's'}` : 'Nenhuma selecionada'}{selected.length > 0 && <small className="demand-summary-names">{carrierSummary(carriers.filter(carrier => selected.includes(carrier.id)).map(carrier => carrier.name))}</small>}</dd></div></dl><div className="quote-info">Depois da publicação, o Bid fica disponível às transportadoras escolhidas e começa o prazo de propostas.</div></aside></div></>}
      {error && <p className="quote-error" role="alert">{error}</p>}
    </form>
    {review && <ActionReviewDialog title="Confirmar publicação" confirmLabel="Publicar Bid" onClose={() => setReview(false)} onConfirm={() => save(true)}><dl className="quote-facts">{[['Empresa / filial', `${org.activeCompany?.name} / ${org.activeBranch?.name}`], ['Origem', form.origin], ['Destino', form.destination], ['Distância', `${quantity(form.distance_km)} km`], ['Produto', form.product], ['Embalagem', form.packaging], ['Volume', `${quantity(form.volume)} ${form.unit}`], ['Janela de carregamento', `${dateLabel(form.loading_date)} a ${dateLabel(form.loading_end_date)}`], ['Veículo', vehicle.data?.name || form.vehicle_requirements || 'Sem preferência'], ['Condição de pagamento', form.payment_terms], ['Transportadoras', `${selected.length} convidada${selected.length === 1 ? '' : 's'}: ${carrierSummary(carriers.filter(carrier => selected.includes(carrier.id)).map(carrier => carrier.name), 5)}`], ['Modalidade', ({ SEALED: 'Concorrência fechada', TARGET: 'Valor-alvo', RANKING: 'Ranking de preço' } as Record<string,string>)[form.quotation_mode]], ['Base de preço', ({ TOTAL: 'Total', PER_TON: 'Por tonelada', PER_TRIP: 'Por viagem' } as Record<string,string>)[form.pricing_basis]], ['Valor-alvo', form.target_value ? money(form.target_value) : 'Não informado'], ['Prazo', form.deadline ? new Date(form.deadline).toLocaleString('pt-BR') : 'Não informado']].map(([label,value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>{error && <p role="alert" className="quote-error">{error}</p>}</ActionReviewDialog>}
  </section>
}
