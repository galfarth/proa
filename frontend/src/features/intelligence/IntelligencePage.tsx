import { useRef, useEffect, useState } from 'react'
import { NavLink } from 'react-router'
import { Button } from '../../components/ui/Button'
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
  return <IntelligenceForm key={`${floor}:${org.scopeKey}`} floor={floor} companyId={org.activeCompany?.id} companyName={org.activeCompany?.name} />
}
function IntelligenceForm({ floor, companyId, companyName }: { floor: boolean; companyId?: string; companyName?: string }) {
  const [selected, setSelected] = useState<Partial<Record<Selection, MasterDataRecord>>>({})
  const [volume, setVolume] = useState(''), [date, setDate] = useState('')
  const [distance, setDistance] = useState(''), [axles, setAxles] = useState('')
  const [table, setTable] = useState(''), [cargo, setCargo] = useState(''), [confirmed, setConfirmed] = useState(false)
  const [busy, setBusy] = useState(false), [error, setError] = useState('')
  const [result, setResult] = useState<FloorResult>(), [prediction, setPrediction] = useState<PredictionResult>()
  const controller = useRef<AbortController | null>(null)
  useEffect(() => () => controller.current?.abort(), [])
  const coefficients = useResource<{ tables: Record<string, { cargo_type: string }[]> }>('/intelligence/antt/coefficients')
  const model = useResource<PredictionResult>(floor ? null : '/intelligence/predictions/status')
  function invalidate() { controller.current?.abort(); setBusy(false); setResult(undefined); setPrediction(undefined); setError('') }
  async function calculate() {
    controller.current?.abort(); const pending = new AbortController(); controller.current = pending
    setBusy(true); setError('')
    try {
      const calculated = await request<FloorResult>('/intelligence/antt/calculate', { table, cargo_type: cargo, axle_count: Number(axles), distance_km: distance, operation_date: date, distance_source: selected.route && String(selected.route.distance_km) === distance ? 'CONFIRMED_ROUTE' : 'MANUAL_CONFIRMED', vehicle_type: selected.vehicle?.name ?? '', classification_confirmed: confirmed }, 'POST', pending.signal)
      if (pending.signal.aborted) return
      setResult(calculated)
      if (!floor) {
        const estimated = await request<PredictionResult>('/intelligence/predictions', { date, origin_city: selected.origin?.city, origin_state: selected.origin?.state, destination_city: selected.destination?.city, destination_state: selected.destination?.state, distance_km: Number(distance), product: selected.product?.name, packaging: selected.packaging?.name, antt_cargo_type: cargo, volume_t: Number(volume), vehicle_type: selected.vehicle?.name, axle_count: Number(axles) }, 'POST', pending.signal)
        if (!pending.signal.aborted) setPrediction(estimated)
      }
    } catch (e) { if (!pending.signal.aborted) setError(errorMessage(e)) }
    finally { if (!pending.signal.aborted) setBusy(false) }
  }
  function select(key: Selection, row: MasterDataRecord | null) {
    invalidate()
    setSelected(previous => ({ ...previous, ...(['origin', 'destination'].includes(key) ? { route: undefined } : {}), [key]: row ?? undefined, ...(key === 'route' && row ? { origin: row.origin_location, destination: row.destination_location } : {}) }))
    if (key === 'route') setDistance(row?.distance_km == null ? '' : String(row.distance_km))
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
          {catalogs.filter(([key]) => !floor || key === 'route').map(([key, resource, label]) => <SearchableSelect key={key} resource={resource} label={label} companyId={companyId} value={selected[key]?.id ?? ''} required={key !== 'route'} onChange={row => select(key, row)} />)}
          {!floor && <Field label="Volume (t)" type="number" min="0.001" step="0.001" required value={volume} onChange={event => setVolume(event.target.value)} />}
          <Field label="Data prevista" type="date" required value={date} onChange={event => setDate(event.target.value)} />
          <Field label="Distância (km)" type="number" min="0.1" step="0.1" required value={distance} onChange={event => setDistance(event.target.value)} /><Field label="Número de eixos" type="number" min="2" max="9" step="1" required value={axles} onChange={event => setAxles(event.target.value)} />
          <Field label="Tabela ANTT"><select required value={table} onChange={e => { setTable(e.target.value); setCargo('') }}><option value="">Selecione o enquadramento</option><option value="A">A — Composição / caminhão simples</option><option value="B">B — Somente unidade de tração</option><option value="C">C — Alto desempenho, composição</option><option value="D">D — Alto desempenho, somente tração</option></select></Field>
          <Field label="Tipo de carga ANTT"><select required value={cargo} onChange={e => setCargo(e.target.value)}><option value="">Selecione a carga</option>{Array.from(new Set((coefficients.data?.tables[table] ?? []).map(r => r.cargo_type))).map(c => <option key={c}>{c}</option>)}</select></Field>
        </div>
        <p className="quote-caption">Distância rodoviária, nunca em linha reta. Tabelas C/D exigem enquadramento de alto desempenho conforme a regulamentação. Carga acondicionada não é automaticamente granel.</p>
        <label className="quote-caption"><input type="checkbox" required checked={confirmed} onChange={e => setConfirmed(e.target.checked)} /> Confirmo a distância, a classificação da carga, os eixos e o enquadramento da operação.</label>
        {coefficients.error && <p role="alert">Não foi possível obter os coeficientes. <button type="button" onClick={coefficients.reload}>Tentar novamente</button></p>}
        <div className="quote-actions intelligence-actions"><Button type="submit" disabled={!companyId || busy || !coefficients.data}>{busy ? 'Calculando…' : 'Calcular'}</Button></div>
      </form>
      <aside className="quote-panel intelligence-result" aria-live="polite">
        {busy && <Loading title="Calculando referências" compact />}
        {error && <p role="alert">{error} Confira também se a combinação de carga/eixos consta na tabela selecionada.</p>}
        <IntelligenceResults floor={result} prediction={prediction ?? model.data} floorOnly={floor} />
      </aside>
    </div>
  </section>
}
