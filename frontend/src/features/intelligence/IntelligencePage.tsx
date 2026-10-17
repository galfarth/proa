import { useRef, useEffect, useState } from 'react'
import { NavLink } from 'react-router'
import { Button } from '../../components/ui/Button'
import { getCatalogRecord } from '../master-data/api'
import { SearchableSelect } from '../master-data/SearchableSelect'
import type { MasterDataRecord, MasterDataResource } from '../master-data/types'
import { useOrganization } from '../organization/useOrganization'
import { Field, Heading } from '../quotation/ui'
import { request, errorMessage, useResource } from '../quotation/api'
import { Loading } from '../../components/feedback/Loading'
import { IntelligenceResults, type FloorResult, type PredictionResult } from './IntelligenceResults'
import '../quotation/quotation.css'
import './intelligence.css'

type Selection = 'origin' | 'destination' | 'product' | 'vehicle' | 'route' | 'packaging'
const catalogs: [Selection, MasterDataResource, string][] = [
  ['route', 'routes', 'Rota cadastrada (opcional)'],
  ['origin', 'locations', 'Origem'], ['destination', 'locations', 'Destino'],
  ['product', 'products', 'Produto'], ['packaging', 'packagings', 'Embalagem'], ['vehicle', 'vehicle-types', 'Tipo de veículo'],
]
export function IntelligencePage({ floor = false }: { floor?: boolean }) {
  const org = useOrganization()
  if (org.loading) return <Loading title="Carregando contexto da operação" />
  return <IntelligenceForm key={`${floor}:${org.scopeKey}`} floor={floor} companyId={org.activeCompany?.id} companyName={org.activeCompany?.name} branchId={org.activeBranch?.id} />
}
function IntelligenceForm({ floor, companyId, companyName, branchId }: { floor: boolean; companyId?: string; companyName?: string; branchId?: string }) {
  const [selected, setSelected] = useState<Partial<Record<Selection, MasterDataRecord>>>({})
  const [volume, setVolume] = useState(''), [date, setDate] = useState('')
  const [distance, setDistance] = useState(''), [axles, setAxles] = useState('')
  const [table, setTable] = useState(''), [cargo, setCargo] = useState(''), [confirmed, setConfirmed] = useState(false)
  const [reference, setReference] = useState(''), [applicable, setApplicable] = useState(false), [performance, setPerformance] = useState(false)
  const [returnReason, setReturnReason] = useState('NONE'), [returnDistance, setReturnDistance] = useState(''), [toll, setToll] = useState('0')
  const [busy, setBusy] = useState(false), [error, setError] = useState('')
  const [result, setResult] = useState<FloorResult>(), [prediction, setPrediction] = useState<PredictionResult>()
  const controller = useRef<AbortController | null>(null)
  useEffect(() => () => controller.current?.abort(), [])
  const coefficients = useResource<{ update_status?: string; confirmed_through?: string; tables: Record<string, { cargo_type: string }[]> }>('/intelligence/antt/coefficients')
  const history = useResource<FloorResult[]>(companyId && branchId ? `/intelligence/antt/history?company_id=${companyId}&branch_id=${branchId}` : null)
  const model = useResource<PredictionResult>(floor ? null : '/intelligence/predictions/status')
  function invalidate() { controller.current?.abort(); setBusy(false); setResult(undefined); setPrediction(undefined); setError('') }
  async function calculate() {
    controller.current?.abort(); const pending = new AbortController(); controller.current = pending
    setBusy(true); setError('')
    try {
      const calculated = await request<FloorResult>('/intelligence/antt/calculate', { company_id: companyId, branch_id: branchId, route_id: selected.route?.id, origin: selected.origin?.name, destination: selected.destination?.name, distance_reference: reference, applicability_confirmed: applicable, high_performance_confirmed: performance, empty_return_required: returnReason !== 'NONE', return_reason: returnReason, return_distance_km: returnReason === 'NONE' ? '0' : returnDistance, toll_value: toll, table, cargo_type: cargo, axle_count: Number(axles), distance_km: distance, operation_date: date, distance_source: selected.route && String(selected.route.distance_km) === distance ? 'CONFIRMED_ROUTE' : 'MANUAL_CONFIRMED', vehicle_type: selected.vehicle?.name ?? '', classification_confirmed: confirmed }, 'POST', pending.signal)
      if (pending.signal.aborted) return
      setResult(calculated); history.reload()
      if (!floor) {
        const estimated = await request<PredictionResult>('/intelligence/predictions', { date, origin_city: selected.origin?.city, origin_state: selected.origin?.state, destination_city: selected.destination?.city, destination_state: selected.destination?.state, distance_km: Number(distance), product: selected.product?.name, packaging: selected.packaging?.name, antt_cargo_type: cargo, volume_t: Number(volume), vehicle_type: selected.vehicle?.name, axle_count: Number(axles) }, 'POST', pending.signal)
        if (!pending.signal.aborted) setPrediction(estimated)
      }
    } catch (e) { if (!pending.signal.aborted) setError(errorMessage(e)) }
    finally { if (!pending.signal.aborted) setBusy(false) }
  }
  async function select(key: Selection, row: MasterDataRecord | null) {
    invalidate()
    if (key === 'route' && row) {
      const pending = new AbortController(); controller.current = pending
      try {
        const scope = { company_id: companyId, branch_id: branchId }
        const [origin, destination] = await Promise.all([
          getCatalogRecord('locations', row.origin_location_id!, scope, pending.signal),
          getCatalogRecord('locations', row.destination_location_id!, scope, pending.signal),
        ])
        if (pending.signal.aborted) return
        setSelected(previous => ({ ...previous, route: row, origin, destination }))
        setDistance(row.distance_km == null ? '' : String(row.distance_km))
        setReference(`Rota cadastrada: ${row.code} — ${row.name}`)
      } catch (e) { if (!pending.signal.aborted) setError(errorMessage(e)) }
      return
    }
    setSelected(previous => ({ ...previous, ...(['origin', 'destination'].includes(key) ? { route: undefined } : {}), [key]: row ?? undefined }))
    if (key === 'route') { setDistance(''); setReference('') }
  }
  return <section className="quote-page intelligence-page">
    <Heading title={floor ? 'Simulador de Piso Mínimo ANTT' : 'Análise preditiva de fretes'} subtitle={floor ? 'Referência regulatória, separada da estimativa de mercado.' : 'Informe a operação para preparar uma estimativa de frete de mercado.'} />
    <nav className="intelligence-tabs" aria-label="Ferramentas de inteligência">
      <NavLink to="/app/intelligence/predictions">Análise preditiva</NavLink>
      <NavLink to="/app/intelligence/antt">Piso Mínimo ANTT</NavLink>
    </nav>
    <div className="intelligence-grid">
      <form className="quote-panel" onSubmit={event => { event.preventDefault(); void calculate() }} onChange={invalidate}>
        <h2>Informações da carga e da rota</h2>
        <p className="quote-caption">{companyName ?? 'Selecione uma empresa na barra superior.'}</p>
        <div className="quote-grid">
          {catalogs.filter(([key]) => !floor || ['route', 'origin', 'destination'].includes(key)).map(([key, resource, label]) => <SearchableSelect key={key} resource={resource} label={label} companyId={companyId} filters={branchId && !['vehicle-types', 'units'].includes(resource) ? { branch_id: branchId } : {}} value={selected[key]?.id ?? ''} required={key !== 'route'} onChange={row => select(key, row)} />)}
          {!floor && <Field label="Volume (t)" type="number" min="0.001" step="0.001" required value={volume} onChange={event => setVolume(event.target.value)} />}
          <Field label="Data prevista" type="date" required value={date} onChange={event => setDate(event.target.value)} />
          <Field label="Distância (km)" type="number" min="0.001" step="0.001" required value={distance} onChange={event => setDistance(event.target.value)} /><Field label="Número de eixos" type="number" min="2" max="20" step="1" required value={axles} onChange={event => setAxles(event.target.value)} />
          <Field label="Fonte da distância rodoviária" required value={reference} onChange={e => setReference(e.target.value)} placeholder="Mapa/roteiro conferido ou rota cadastrada" minLength={5} maxLength={500} />
          <Field label="Tabela ANTT"><select required value={table} onChange={e => { setTable(e.target.value); setCargo('') }}><option value="">Selecione o enquadramento</option><option value="A">A — Composição / caminhão simples</option><option value="B">B — Somente unidade de tração</option><option value="C">C — Alto desempenho, composição</option><option value="D">D — Alto desempenho, somente tração</option></select></Field>
          <Field label="Tipo de carga ANTT"><select required value={cargo} onChange={e => { setCargo(e.target.value); if (e.target.value.toLowerCase().includes('conteiner')) setReturnReason('CONTAINER') }}><option value="">Selecione a carga</option>{Array.from(new Set((coefficients.data?.tables[table] ?? []).map(r => r.cargo_type))).map(c => <option key={c}>{c}</option>)}</select></Field>
        </div>
        <p className="quote-caption">Distância rodoviária, nunca em linha reta. Tabelas C/D exigem enquadramento de alto desempenho conforme a regulamentação. Carga acondicionada não é automaticamente granel.</p>
        <div className="antt-confirmations">
        <label className="quote-caption"><input type="checkbox" required checked={applicable} onChange={e => setApplicable(e.target.checked)} /> Operação remunerada nacional de carga lotação, com veículo a diesel; não é carga própria, TAC-agregado ou transporte internacional.</label>
        {['C', 'D'].includes(table) && <label className="quote-caption"><input type="checkbox" required checked={performance} onChange={e => setPerformance(e.target.checked)} /> Confirmo alto desempenho: frota dedicada/fidelizada, dois ou três turnos e carga/descarga em até três horas sob responsabilidade do contratante.</label>}
        <label className="quote-caption"><input type="checkbox" required checked={confirmed} onChange={e => setConfirmed(e.target.checked)} /> Confirmo a distância, a classificação da carga, os eixos e o enquadramento da operação.</label>
        </div>
        <details className="antt-additions" open={returnReason !== 'NONE' || undefined}><summary>Retorno vazio obrigatório e pedágio</summary><div className="quote-grid">
          <Field label="Enquadramento do retorno"><select value={returnReason} onChange={e => setReturnReason(e.target.value)}><option value="NONE">Não se aplica</option><option value="CONTAINER">Contêiner</option><option value="DEDICATED_CERTIFIED">Frota dedicada por razão sanitária/certificação</option></select></Field>
          {returnReason !== 'NONE' && <Field label="Distância contratual do retorno (km)" type="number" required min="0.001" step="0.001" value={returnDistance} onChange={e => setReturnDistance(e.target.value)} />}
          <Field label="Pedágio da operação (R$)" type="number" min="0" step="0.01" required value={toll} onChange={e => setToll(e.target.value)} />
        </div><p className="quote-caption">Informe o retorno quando obrigatório e acrescente o pedágio quando houver. Não estimamos essas parcelas automaticamente.</p></details>
        {coefficients.data?.update_status === 'UPDATE_FAILED' && <p role="status" className="quote-caption">A última consulta de atualização falhou. A versão validada foi preservada; cálculos ficam limitados ao período confirmado.</p>}
        {coefficients.error && <p role="alert">Não foi possível obter os coeficientes. <button type="button" onClick={coefficients.reload}>Tentar novamente</button></p>}
        <div className="quote-actions intelligence-actions"><Button type="submit" disabled={!companyId || !branchId || busy || !coefficients.data}>{busy ? 'Calculando…' : 'Calcular'}</Button></div>
      </form>
      <aside className="quote-panel intelligence-result" aria-live="polite">
        {busy && <Loading title="Calculando referências" compact />}
        {error && <p role="alert">{error} Confira também se a combinação de carga/eixos consta na tabela selecionada.</p>}
        <IntelligenceResults floor={result} prediction={prediction ?? model.data} floorOnly={floor} />
        <details className="antt-history"><summary>Simulações salvas nesta filial</summary>
          {history.loading ? <Loading compact title="Carregando histórico" /> : history.error ? <p role="alert">Não foi possível consultar o histórico. <button type="button" onClick={history.reload}>Tentar novamente</button></p> : Array.isArray(history.data) && history.data.length ? <ul>{history.data.map(item => <li key={item.calculation_id}><Button variant="outline" type="button" onClick={() => { invalidate(); setResult(item) }}>{item.parameters.operation_date} • {item.parameters.origin} → {item.parameters.destination}</Button></li>)}</ul> : <p>Nenhuma simulação salva nesta filial.</p>}
        </details>
      </aside>
    </div>
  </section>
}
