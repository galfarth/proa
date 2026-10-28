import { UFS } from '../../utils/uf'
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
import { HistoricalAnalysis } from './HistoricalAnalysis'
import { CommercialQuote } from './CommercialQuote'
import { interstateIcms } from './icms'
import { MunicipalitySelect, type Municipality } from './MunicipalitySelect'
import '../quotation/quotation.css'
import './intelligence.css'

type Selection = 'origin' | 'destination' | 'product' | 'vehicle' | 'route' | 'packaging'
function asRecord(value: Municipality): MasterDataRecord {
  return { id: value.id, code: value.code, name: value.name, city: value.city, state: value.state, is_active: true }
}
function asMunicipality(value?: MasterDataRecord): Municipality | undefined {
  if (!value || !value.code.startsWith('IBGE-') || !value.state) return undefined
  return { id: value.id, code: value.code, ibge_code: value.code.slice(5), name: value.name, city: value.city ?? value.name.split('/')[0], state: value.state, is_active: true }
}
const catalogs: [Selection, MasterDataResource, string][] = [
  ['route', 'routes', 'Rota cadastrada (opcional)'],
  ['product', 'products', 'Produto'], ['packaging', 'packagings', 'Embalagem'], ['vehicle', 'vehicle-types', 'Tipo de veículo'],
]
export function IntelligencePage({ floor = false }: { floor?: boolean }) {
  const org = useOrganization()
  if (org.loading) return <Loading title="Carregando contexto da operação" />
  return <IntelligenceForm key={`${floor}:${org.scopeKey}`} floor={floor} companyId={org.activeCompany?.id} companyName={org.activeCompany?.name} branchId={org.activeBranch?.id} />
}

type AnttVersion = { id: string; code: string; regulation: string; act_type: string; act_number: string; publication_date: string; effective_from: string; effective_until: string | null; confirmed_through: string; source: string; source_sha256: string; coefficients_sha256: string; diesel_reference_price: string; coefficient_count: number }
type AnttCurve = { status: string; version: string; regulation: string; effective_from: string; confirmed_through: string; source: string; table: string; cargo_type: string; axle_count: number; CCD: string; CC: string; formula: string; exclusions: string; points: { distance_km: string; base_floor: string }[] }
type AnttCategoryCurve = { status: string; version: string; source: string; cargo_type: string; axle_count: number; excluded_categories: string[]; exclusion_reasons: Record<string, string>; methodology_note: string; series: Record<string, { distance_km: string; base_floor: string }[]> }
function actNumber(version: AnttVersion) { return version.act_number.includes('/') ? version.act_number : `${version.act_number}/2026` }

function AnttVersionHistory({ versions, onSelectDate }: { versions: ReturnType<typeof useResource<AnttVersion[]>>; onSelectDate: (value: string) => void }) {
  return <details className="antt-history intel-normative-history"><summary>Versões normativas persistidas</summary>
    {versions.loading ? <Loading compact title="Carregando versões oficiais" /> : versions.error ? <p role="alert">Não foi possível consultar as versões normativas. <button type="button" onClick={versions.reload}>Tentar novamente</button></p> : versions.data?.length ? <div className="experiment-table-scroll"><table><thead><tr><th>Ato / versão</th><th>Vigência</th><th>Coeficientes</th><th>Diesel referência</th><th>Fonte</th><th></th></tr></thead><tbody>{versions.data.map(version => <tr key={version.id}><td>{version.act_type} {actNumber(version)}<br /><small>{version.code}</small></td><td>{version.effective_from} a {version.effective_until ?? 'sem fim registrado'}<br /><small>Confirmada até {version.confirmed_through}</small></td><td>{version.coefficient_count}<br /><small>SHA-256 {version.coefficients_sha256.slice(0, 12)}…</small></td><td>R$ {version.diesel_reference_price}/l</td><td><a href={version.source} target="_blank" rel="noreferrer">Abrir fonte oficial</a><br /><small>Publicada {version.publication_date}</small></td><td><Button type="button" variant="outline" onClick={() => onSelectDate(version.effective_from)}>Usar data</Button></td></tr>)}</tbody></table></div> : <p>Nenhuma versão normativa foi persistida.</p>}
    <p className="quote-caption">O PROA calcula somente para datas cobertas pela vigência e confirmação da versão armazenada. Nova publicação exige importação e validação controladas; não há atualização automática de coeficientes.</p>
  </details>
}

function IntelligenceForm({ floor, companyId, companyName, branchId }: { floor: boolean; companyId?: string; companyName?: string; branchId?: string }) {
  const [selected, setSelected] = useState<Partial<Record<Selection, MasterDataRecord>>>({})
  const [step, setStep] = useState(1)
  const [volume, setVolume] = useState(''), [date, setDate] = useState('')
  const [distance, setDistance] = useState(''), [axles, setAxles] = useState('')
  const [originUf, setOriginUf] = useState(''), [destinationUf, setDestinationUf] = useState('')
  const [cargo, setCargo] = useState(''), [contractedUnit, setContractedUnit] = useState(''), [confirmed, setConfirmed] = useState(false)
  const [performanceChoice, setPerformanceChoice] = useState('')
  const [highPerformanceConfirmed, setHighPerformanceConfirmed] = useState(false)
  const [reference, setReference] = useState(''), [applicable, setApplicable] = useState(false)
  const [emptyReturn, setEmptyReturn] = useState(''), [returnReason, setReturnReason] = useState(''), [returnDistance, setReturnDistance] = useState(''), [toll, setToll] = useState('')
  const [busy, setBusy] = useState(false), [error, setError] = useState('')
  const [result, setResult] = useState<FloorResult>(), [prediction, setPrediction] = useState<PredictionResult>()
  const [curve, setCurve] = useState<AnttCurve>(), [curveError, setCurveError] = useState('')
  const [categoryCurve, setCategoryCurve] = useState<AnttCategoryCurve>(), [categoryCurveError, setCategoryCurveError] = useState('')
  const controller = useRef<AbortController | null>(null)
  const formRef = useRef<HTMLFormElement>(null)
  useEffect(() => () => controller.current?.abort(), [])
  const performance = performanceChoice === 'YES'
  const table = contractedUnit ? (performance ? (contractedUnit === 'COMPOSITION' ? 'C' : 'D') : (contractedUnit === 'COMPOSITION' ? 'A' : 'B')) : ''
  const coefficientsPath = date ? `/intelligence/antt/coefficients?operation_date=${date}` : '/intelligence/antt/coefficients'
  const coefficients = useResource<{ update_status?: string; confirmed_through?: string; tables: Record<string, { cargo_type: string; axle_count: number }[]> }>(coefficientsPath)
  const latestCoefficients = useResource<{ tables: Record<string, { cargo_type: string; axle_count: number }[]> }>('/intelligence/antt/coefficients')
  const versions = useResource<AnttVersion[]>(floor ? '/intelligence/antt/versions' : null)
  const applicableVersion = versions.data?.find(version => date >= version.effective_from && date <= version.confirmed_through && (!version.effective_until || date <= version.effective_until))
  const nearestVersion = versions.data?.filter(version => version.effective_from <= date).sort((left, right) => right.effective_from.localeCompare(left.effective_from))[0]
  const dateCoverageMessage = floor && date && versions.data?.length && !applicableVersion
    ? `O PROA não possui coeficientes oficiais confirmados para ${date.split('-').reverse().join('/')}. ${nearestVersion ? `${nearestVersion.act_type} ${actNumber(nearestVersion)} foi confirmada somente até ${nearestVersion.confirmed_through.split('-').reverse().join('/')}.` : 'A data é anterior à primeira versão normativa armazenada.'} O cálculo fica bloqueado até existir uma versão validada para a data.`
    : ''
  const availableTables = coefficients.data?.tables ?? latestCoefficients.data?.tables ?? {}
  const coefficientRows = Object.values(availableTables).flat()
  const axleOptions = Array.from(new Set(coefficientRows.filter(row => !cargo || row.cargo_type === cargo).map(row => row.axle_count))).sort((a, b) => a - b)
  const history = useResource<FloorResult[]>(companyId && branchId ? `/intelligence/antt/history?company_id=${companyId}&branch_id=${branchId}` : null)
  const model = useResource<PredictionResult>(floor ? null : '/intelligence/predictions/status')
  function invalidate() { controller.current?.abort(); setBusy(false); setResult(undefined); setPrediction(undefined); setCurve(undefined); setCurveError(''); setCategoryCurve(undefined); setCategoryCurveError(''); setError('') }
  function resetRegulatoryConfirmation() {
    invalidate()
    setConfirmed(false)
    setApplicable(false)
    setHighPerformanceConfirmed(false)
  }
  async function calculate() {
    controller.current?.abort(); const pending = new AbortController(); controller.current = pending
    setBusy(true); setError('')
    try {
      const calculated = await request<FloorResult>('/intelligence/antt/calculate', { company_id: companyId, branch_id: branchId, route_id: floor ? undefined : selected.route?.id, origin: floor ? originUf : selected.origin?.name, destination: floor ? destinationUf : selected.destination?.name, distance_reference: floor ? 'Distância informada manualmente; fonte não informada.' : reference, applicability_confirmed: applicable, high_performance_confirmed: highPerformanceConfirmed, contracted_vehicle_unit: contractedUnit, operation_mode: performance ? 'HIGH_PERFORMANCE' : 'CONVENTIONAL', empty_return_required: emptyReturn === 'YES', return_reason: emptyReturn === 'YES' ? returnReason : 'NONE', return_distance_km: emptyReturn === 'YES' ? returnDistance : null, toll_value: toll, table, cargo_type: cargo, axle_count: Number(axles), distance_km: distance, operation_date: date, distance_source: !floor && selected.route && String(selected.route.distance_km) === distance ? 'CONFIRMED_ROUTE' : 'MANUAL_CONFIRMED', vehicle_type: selected.vehicle?.name ?? '', classification_confirmed: confirmed }, 'POST', pending.signal)
      if (pending.signal.aborted) return
      setResult(calculated); history.reload()
      if (floor) setStep(3)
      if (floor) {
        const km = Number(distance)
        const distances = [...new Set([km * 0.5, km, km * 1.5, km * 2].map(value => Number(value.toFixed(3))))].filter(value => value > 0 && value <= 100000)
        try {
          const scenario = await request<AnttCurve>('/intelligence/antt/distance-curve', { operation_date: date, table, cargo_type: cargo, axle_count: Number(axles), distances_km: distances.length > 1 ? distances : [km, Math.min(100000, km + 1)] }, 'POST', pending.signal)
          if (!pending.signal.aborted) setCurve(scenario)
        } catch (cause) { if (!pending.signal.aborted) setCurveError(errorMessage(cause)) }
        try {
          const comparison = await request<AnttCategoryCurve>('/intelligence/antt/category-curve', { operation_date: date, cargo_type: cargo, axle_count: Number(axles), distances_km: distances.length > 1 ? distances : [km, Math.min(100000, km + 1)], high_performance_confirmed: highPerformanceConfirmed }, 'POST', pending.signal)
          if (!pending.signal.aborted) setCategoryCurve(comparison)
        } catch (cause) { if (!pending.signal.aborted) setCategoryCurveError(errorMessage(cause)) }
      } else {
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
        const municipality = async (location: MasterDataRecord) => {
          if (!location.city || !location.state) return undefined
          const result = await request<{ items: { ibge_code: string; name: string; state: string }[] }>(`/integrations/municipalities?query=${encodeURIComponent(location.city)}&state=${encodeURIComponent(location.state)}`, undefined, undefined, pending.signal)
          const match = result.items.find(item => item.name.localeCompare(location.city ?? '', 'pt-BR', { sensitivity: 'base' }) === 0)
          return match ? { id: match.ibge_code, code: `IBGE-${match.ibge_code}`, name: `${match.name}/${match.state}`, city: match.name, state: match.state, is_active: true as const } : undefined
        }
        const [originMunicipality, destinationMunicipality] = await Promise.all([municipality(origin), municipality(destination)])
        if (pending.signal.aborted) return
        setSelected(previous => ({ ...previous, route: row, origin: originMunicipality, destination: destinationMunicipality }))
        setConfirmed(false); setApplicable(false); setHighPerformanceConfirmed(false)
        setDistance(row.distance_km == null ? '' : String(row.distance_km))
        setReference(`Rota cadastrada: ${row.code} — ${row.name}`)
        if (!originMunicipality || !destinationMunicipality) setError('A rota não correspondeu a dois municípios oficiais do IBGE. Selecione origem e destino na lista para confirmar o cálculo.')
      } catch (e) { if (!pending.signal.aborted) setError(errorMessage(e)) }
      return
    }
    setSelected(previous => ({ ...previous, ...(['origin', 'destination'].includes(key) ? { route: undefined } : {}), [key]: row ?? undefined }))
    if (key === 'origin' || key === 'destination') { setDistance(''); setReference(''); setConfirmed(false); setApplicable(false) }
    if (key === 'route') { setDistance(''); setReference('') }
  }
  return <section className="quote-page intelligence-page">
    <Heading title={floor ? 'Simulador de Piso Mínimo ANTT' : 'Análise preditiva de fretes'} subtitle={floor ? 'Calcule o valor mínimo regulatório para a operação informada.' : 'Analise a série histórica da CONAB e compare métodos; a previsão operacional permanece desativada até validação suficiente.'} />
    <nav className="intelligence-tabs" aria-label="Ferramentas de inteligência">
      <NavLink to="/app/intelligence/predictions">Análise preditiva</NavLink>
      <NavLink to="/app/intelligence/antt">Piso Mínimo ANTT</NavLink>
    </nav>
    {!floor && <HistoricalAnalysis />}
    {!floor && model.loading && <Loading title="Verificando disponibilidade da estimativa por operação" />}
    {!floor && model.error && <p className="intel-alert" role="alert">Não foi possível verificar a disponibilidade do modelo. <button type="button" onClick={model.reload}>Tentar novamente</button></p>}
    {!floor && model.data && model.data.status !== 'READY' && <section className="quote-panel intel-model-unavailable"><span className="intel-eyebrow">ANÁLISE RETROSPECTIVA DISPONÍVEL</span><h2>Estimativa para uma nova operação indisponível</h2><p>Os dados permitem comparar métodos com preços históricos da CONAB, mas não sustentam uma cotação para uma operação futura. Use os filtros acima para testar previsões em competências passadas; nenhum valor futuro será inventado.</p></section>}
    {!floor && model.data?.experimental_evaluation && <section className="quote-panel"><h2>Resumo do experimento registrado</h2><p>Relatório anterior, independente da disponibilidade da base detalhada neste computador. Não é previsão para uma nova operação.</p><p>{model.data.experimental_evaluation.period.join(' a ')} · {model.data.experimental_evaluation.records.used} observações usadas de {model.data.experimental_evaluation.records.input} · {model.data.experimental_evaluation.records.rejected} rejeitadas.</p><ul>{Object.entries(model.data.experimental_evaluation.models).map(([name, values]) => <li key={name}>{name}: erro absoluto médio no teste R$ {values.test.MAE.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}/t</li>)}</ul><p>{model.data.experimental_evaluation.limitations.join(' ')}</p></section>}
    {(floor || model.data?.status === 'READY') && <div className={`intelligence-grid${floor && step === 3 ? ' intelligence-grid--result' : ''}`}>
      <form ref={formRef} className="quote-panel" onSubmit={event => { event.preventDefault(); void calculate() }} onChange={invalidate}>
        <h2>{floor ? 'Calcular Piso Mínimo de Frete' : 'Informações da carga e da rota'}</h2>
        <p className="quote-caption">{companyName ?? 'Selecione uma empresa na barra superior.'}</p>
        {floor && <div className="quote-grid">
          <Field label="UF de origem"><select required value={originUf} onChange={event => setOriginUf(event.target.value)}><option value="">Selecione</option>{UFS.map(uf => <option key={uf} value={uf}>{uf}</option>)}</select></Field>
          <Field label="UF de destino"><select required value={destinationUf} onChange={event => setDestinationUf(event.target.value)}><option value="">Selecione</option>{UFS.map(uf => <option key={uf} value={uf}>{uf}</option>)}</select></Field>
          <Field label="Data da operação" type="date" lang="pt-BR" required value={date} onChange={event => { resetRegulatoryConfirmation(); setDate(event.target.value); setAxles('') }} />
        </div>}
        {floor && originUf && destinationUf && <p className="quote-caption">{interstateIcms(originUf, destinationUf) == null ? 'Operação interna: informe e confirme a alíquota aplicável na composição comercial.' : `ICMS interestadual de referência: ${interstateIcms(originUf, destinationUf)}%. Confirme o enquadramento fiscal; a alíquota pode ser ajustada na composição comercial.`} <a href="https://legis.senado.leg.br/norma/586152/publicacao?tipoDocumento=RSF&tipoTexto=ATU" target="_blank" rel="noreferrer">Resolução do Senado nº 22/1989</a>.</p>}
        {!floor && <div className="quote-grid">
          {catalogs.filter(([key]) => key === 'route').map(([key, resource, label]) => <SearchableSelect key={key} resource={resource} label={label} companyId={companyId} filters={branchId && !['vehicle-types', 'units'].includes(resource) ? { branch_id: branchId } : {}} value={selected[key]?.id ?? ''} required={false} onChange={row => select(key, row)} />)}
          <MunicipalitySelect label="Origem (município/UF)" value={asMunicipality(selected.origin)} onChange={value => { if (value) void select('origin', asRecord(value)); else void select('origin', null) }} />
          <MunicipalitySelect label="Destino (município/UF)" value={asMunicipality(selected.destination)} onChange={value => { if (value) void select('destination', asRecord(value)); else void select('destination', null) }} />
          <Field label={floor ? 'Data da operação' : 'Data prevista'} type="date" lang="pt-BR" required value={date} onChange={event => { resetRegulatoryConfirmation(); setDate(event.target.value); setAxles('') }} />
          <Field label="Distância rodoviária (km)" type="number" min="0.001" step="0.001" required value={distance} onChange={event => { resetRegulatoryConfirmation(); if (selected.route && Number(selected.route.distance_km) !== Number(event.target.value)) { setSelected(previous => ({ ...previous, route: undefined })); setReference('') } setDistance(event.target.value) }} />
          <Field label="Fonte da distância rodoviária" required value={reference} onChange={e => { resetRegulatoryConfirmation(); setReference(e.target.value) }} placeholder="Rota cadastrada ou roteiro rodoviário conferido" minLength={5} maxLength={500} />
        </div>}
        {!floor && <div className="quote-grid">
          {catalogs.filter(([key]) => ['product', 'packaging', 'vehicle'].includes(key)).map(([key, resource, label]) => <SearchableSelect key={key} resource={resource} label={label} companyId={companyId} value={selected[key]?.id ?? ''} required onChange={row => select(key, row)} />)}
          <Field label="Tipo de carga ANTT"><select required value={cargo} onChange={e => setCargo(e.target.value)}><option value="">Selecione a classificação normativa</option>{Array.from(new Set(Object.values(coefficients.data?.tables ?? {}).flat().map(row => row.cargo_type))).map(value => <option key={value}>{value}</option>)}</select></Field>
          <Field label="Configuração de eixos"><select required value={axles} onChange={event => setAxles(event.target.value)}><option value="">Selecione após a carga</option>{axleOptions.map(value => <option key={value} value={value}>{value} eixos</option>)}</select></Field>
          <Field label="Volume (t)" type="number" min="0.001" step="0.001" required value={volume} onChange={event => setVolume(event.target.value)} />
        </div>}
        {floor && <>
          <p className="quote-caption">Escolha características reais da contratação. O PROA determina a tabela correspondente e lista somente configurações de eixos publicadas para essa combinação.</p>
          <div className="quote-grid">
            <Field label="Tipo de carga ANTT"><select required value={cargo} onChange={event => { resetRegulatoryConfirmation(); setCargo(event.target.value); setAxles(''); if (event.target.value.toLowerCase().includes('conteiner')) { setEmptyReturn('YES'); setReturnReason('CONTAINER') } else if (returnReason === 'CONTAINER') { setEmptyReturn(''); setReturnReason(''); setReturnDistance('') } }}><option value="">Selecione o tipo de carga</option>{Array.from(new Set(coefficientRows.map(row => row.cargo_type))).map(value => <option key={value}>{value}</option>)}</select></Field>
            <Field label="Distância rodoviária (km)" type="number" min="0.001" step="0.001" required value={distance} onChange={event => { resetRegulatoryConfirmation(); setDistance(event.target.value) }} />
            <Field label="Número de eixos"><select required value={axles} onChange={event => setAxles(event.target.value)} disabled={!cargo}><option value="">Selecione a configuração</option>{axleOptions.map(value => <option key={value} value={value}>{value} eixos</option>)}</select></Field>
            <fieldset className="antt-choice-group">
              <legend>É composição veicular? <small>(veículo automotor + implemento ou caminhão simples)</small></legend>
              <label><input type="radio" name="antt-composition" value="COMPOSITION" required checked={contractedUnit === 'COMPOSITION'} onChange={() => { resetRegulatoryConfirmation(); setContractedUnit('COMPOSITION') }} /> Sim</label>
              <label><input type="radio" name="antt-composition" value="TRACTOR" checked={contractedUnit === 'TRACTOR'} onChange={() => { resetRegulatoryConfirmation(); setContractedUnit('TRACTOR') }} /> Não</label>
            </fieldset>
            <fieldset className="antt-choice-group">
              <legend>É operação de alto desempenho?</legend>
              <label><input type="radio" name="antt-performance" value="YES" required checked={performanceChoice === 'YES'} onChange={() => { resetRegulatoryConfirmation(); setPerformanceChoice('YES') }} /> Sim</label>
              <label><input type="radio" name="antt-performance" value="NO" checked={performanceChoice === 'NO'} onChange={() => { resetRegulatoryConfirmation(); setPerformanceChoice('NO') }} /> Não</label>
            </fieldset>
            <fieldset className="antt-choice-group">
              <legend>Retorno vazio obrigatório?</legend>
              <label><input type="radio" name="antt-empty-return" value="YES" required checked={emptyReturn === 'YES'} onChange={() => { setEmptyReturn('YES'); setReturnReason(cargo.toLowerCase().includes('conteiner') ? 'CONTAINER' : ''); setReturnDistance('') }} /> Sim</label>
              <label><input type="radio" name="antt-empty-return" value="NO" checked={emptyReturn === 'NO'} onChange={() => { setEmptyReturn('NO'); setReturnReason('NONE'); setReturnDistance('') }} /> Não</label>
            </fieldset>
            {emptyReturn === 'YES' && <>
              {cargo.toLowerCase().includes('conteiner') ? <p className="quote-caption antt-return-note">A carga conteinerizada selecionada determina a hipótese de retorno vazio aplicável.</p> : <Field label="Hipótese normativa do retorno vazio"><select required value={returnReason} onChange={event => setReturnReason(event.target.value)}><option value="">Selecione a hipótese</option><option value="DEDICATED_CERTIFIED">Frota dedicada por razão sanitária/certificação</option></select></Field>}
              <Field label="Distância do retorno vazio (km)" type="number" required min="0.001" step="0.001" value={returnDistance} onChange={event => setReturnDistance(event.target.value)} />
            </>}
            <Field label="Pedágio da operação (R$)" type="number" min="0" step="0.01" required value={toll} onChange={event => setToll(event.target.value)} />
          </div>
          <p className="quote-caption antt-return-note">Informe o pedágio real; digite 0 somente após confirmar que não há cobrança. O pedágio é apresentado separadamente e não compõe o piso mínimo.</p>
          <div className="antt-confirmations">
            <label className="quote-caption"><input type="checkbox" required checked={applicable} onChange={event => setApplicable(event.target.checked)} /> Confirmo que é transporte remunerado nacional, por viagem, em carga lotação, com veículo a diesel, e que não é carga própria, TAC-agregado ou outra hipótese excluída.</label>
            {performance && <label className="quote-caption"><input type="checkbox" required checked={highPerformanceConfirmed} onChange={event => setHighPerformanceConfirmed(event.target.checked)} /> Confirmo os requisitos de alto desempenho: frota dedicada/fidelizada, dois ou três turnos e carga/descarga em até três horas sob responsabilidade do contratante.</label>}
            <label className="quote-caption"><input type="checkbox" required checked={confirmed} onChange={event => setConfirmed(event.target.checked)} /> Confirmo a distância rodoviária, a classificação da carga, os eixos e as características da contratação.</label>
          </div>
        </>}
        {coefficients.data?.update_status === 'UPDATE_FAILED' && <p role="status" className="quote-caption">A última consulta de atualização falhou. A versão validada foi preservada; cálculos ficam limitados ao período confirmado.</p>}
        {dateCoverageMessage && <p role="alert" className="intel-alert antt-coverage-alert">{dateCoverageMessage}</p>}
        {coefficients.error && !dateCoverageMessage && <div className="intel-alert antt-coverage-alert" role="alert"><span>Não foi possível carregar os coeficientes oficiais agora. Confira a conexão e tente novamente.</span><Button type="button" variant="outline" onClick={coefficients.reload}>Tentar novamente</Button></div>}
        {floor && <AnttVersionHistory versions={versions} onSelectDate={value => { setDate(value); setResult(undefined); setStep(1) }} />}
        {floor && <div className="quote-actions intelligence-actions"><Button type="submit" disabled={!companyId || !branchId || busy || !coefficients.data || !!dateCoverageMessage}>{busy ? 'Calculando…' : 'Calcular'}</Button></div>}
        {!floor && <div className="quote-actions intelligence-actions"><Button type="submit" disabled={!companyId || !branchId || busy || !coefficients.data}>{busy ? 'Calculando…' : 'Consultar estimativa'}</Button></div>}
      </form>
      <aside className="quote-panel intelligence-result" aria-live="polite">
        {busy && <Loading title="Calculando referências" compact />}
        {error && <p role="alert">{error} Confira também se a combinação de carga/eixos consta na tabela selecionada.</p>}
        <IntelligenceResults floor={result} prediction={prediction ?? model.data} floorOnly={floor} />
        {floor && result && <CommercialQuote key={result.calculation_id} floor={result} companyId={companyId} branchId={branchId} suggestedIcms={interstateIcms(result.parameters.origin, result.parameters.destination)} />}
        {floor && <AnttDistanceScenario curve={curve} error={curveError} />}
        {floor && <AnttCategoryScenario curve={categoryCurve} error={categoryCurveError} />}
        <details className="antt-history"><summary>Simulações salvas nesta filial</summary>
          {history.loading ? <Loading compact title="Carregando histórico" /> : history.error ? <p role="alert">Não foi possível consultar o histórico. <button type="button" onClick={history.reload}>Tentar novamente</button></p> : Array.isArray(history.data) && history.data.length ? <ul>{history.data.map(item => <li key={item.calculation_id}><Button variant="outline" type="button" onClick={() => { invalidate(); setResult(item) }}>{item.parameters.operation_date} • {item.parameters.origin} → {item.parameters.destination}</Button></li>)}</ul> : <p>Nenhuma simulação salva nesta filial.</p>}
        </details>
      </aside>
    </div>}
  </section>
}

function AnttDistanceScenario({ curve, error }: { curve?: AnttCurve; error: string }) {
  if (error) return <p className="quote-caption" role="status">A curva comparativa não ficou disponível: {error}</p>
  if (!curve) return null
  const values = curve.points.map(point => Number(point.base_floor))
  const max = Math.max(...values), min = Math.min(...values), range = max - min || 1
  const positions = curve.points.map((point, index) => ({ x: 36 + index * 208, y: 176 - (Number(point.base_floor) - min) / range * 112 }))
  return <section className="quote-panel ant-distance-curve"><span className="intel-eyebrow">CENÁRIO REGULATÓRIO</span><h3>Variação da distância</h3><p className="quote-caption">Base da fórmula oficial para {curve.table} · {curve.cargo_type} · {curve.axle_count} eixos.</p><svg viewBox="0 0 680 210" role="img" aria-label="Piso base por distância calculado com coeficientes da versão vigente"><title>{curve.formula}; {curve.version}</title>{[0,1,2].map(i=><line key={i} x1="30" x2="650" y1={40+i*60} y2={40+i*60} className="chart-gridline"/>)}<polyline points={positions.map(point=>`${point.x},${point.y}`).join(' ')} className="chart-line actual"/>{positions.map((point,index)=><g key={curve.points[index].distance_km}><circle cx={point.x} cy={point.y} r="4" className="chart-dot actual"><title>{curve.points[index].distance_km} km: R$ {curve.points[index].base_floor}</title></circle><text x={point.x} y="196" textAnchor="middle">{curve.points[index].distance_km} km</text><text x={point.x} y={point.y-10} textAnchor="middle">R$ {Number(curve.points[index].base_floor).toLocaleString('pt-BR',{minimumFractionDigits:2})}</text></g>)}</svg><p className="quote-caption">{curve.exclusions} Versão {curve.version}, válida desde {curve.effective_from} e confirmada até {curve.confirmed_through}. <a href={curve.source} target="_blank" rel="noreferrer">Fonte ANTT</a>.</p></section>
}

function AnttCategoryScenario({ curve, error }: { curve?: AnttCategoryCurve; error: string }) {
  if (error) return <p className="quote-caption" role="status">A comparação por enquadramento não ficou disponível: {error}</p>
  if (!curve) return null
  const categories = Object.keys(curve.series)
  if (!categories.length) return <p className="quote-caption" role="status">Não há combinações oficiais comparáveis para esta carga e eixos.</p>
  const allValues = categories.flatMap(category => curve.series[category].map(point => Number(point.base_floor)))
  const minimum = Math.min(...allValues), maximum = Math.max(...allValues), range = maximum - minimum || 1
  const palette = ['actual', 'predicted', 'error', 'neutral']
  const series = categories.map((category, index) => ({ category, color: palette[index % palette.length], points: curve.series[category].map((point, item) => ({ x: 36 + item * 208, y: 174 - (Number(point.base_floor) - minimum) / range * 112, ...point })) }))
  return <section className="quote-panel ant-distance-curve"><span className="intel-eyebrow">COMPARAÇÃO REGULATÓRIA</span><h3>Enquadramentos disponíveis</h3><p className="quote-caption">Mesmo tipo de carga, eixos e distância. As categorias representam configurações distintas; compare os valores sem presumir equivalência operacional.</p><svg viewBox="0 0 680 210" role="img" aria-label="Comparação da fórmula-base por categoria ANTT">{[0,1,2].map(i=><line key={i} x1="30" x2="650" y1={40+i*60} y2={40+i*60} className="chart-gridline"/>)}{series.map(line=><g key={line.category}><polyline points={line.points.map(point=>`${point.x},${point.y}`).join(' ')} className={`chart-line ${line.color}`}/>{line.points.map(point=><circle key={point.distance_km} cx={point.x} cy={point.y} r="4" className={`chart-dot ${line.color}`}><title>Tabela {line.category}; {point.distance_km} km: R$ {point.base_floor}</title></circle>)}</g>)}{series[0].points.map(point=><text key={point.distance_km} x={point.x} y="196" textAnchor="middle">{point.distance_km} km</text>)}</svg><div className="intel-category-legend">{series.map(line=><span key={line.category}><i className={line.color}/>Tabela {line.category}</span>)}</div><p className="quote-caption">{curve.methodology_note} Categorias fora do gráfico: {curve.excluded_categories.length ? curve.excluded_categories.map(category => `${category} (${curve.exclusion_reasons[category]})`).join('; ') : 'nenhuma'}. <a href={curve.source} target="_blank" rel="noreferrer">Fonte ANTT</a>.</p></section>
}
