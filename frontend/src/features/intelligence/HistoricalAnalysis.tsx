import { useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Button } from '../../components/ui/Button'
import { Loading } from '../../components/feedback/Loading'
import { Field } from '../quotation/ui'
import { errorMessage, request, useResource } from '../quotation/api'

type RouteOption = { origin_city: string; origin_state: string; destination_city: string; destination_state: string; route_key: string; observations?: number; competencies?: number; supports_backtest?: boolean }
type Catalog = { status: string; source: string; unit: string; records: number; rejected_records: number; rejection_reasons?: Record<string, number>; dataset_hash: string; period: string[]; observed_months: string[]; missing_months: string[]; distance_range_km: number[]; routes: RouteOption[]; covered_states?: string[]; product_coverage?: string; temporal_frequency?: string; observation_unit?: string; source_documents?: number; source_urls?: string[]; provenance_reviewed_on?: string; unavailable_attributes: string[]; forecast_horizons: { status: string; reason: string } }
type Metric = { MAE: number | null; RMSE: number | null; MAPE: number | null; R2: number | null; rows: number }
type Point = { date: string; route_key: string; origin_city: string; origin_state: string; destination_city: string; destination_state: string; distance_km: number; actual: number; model: string; predicted: number; error: number; absolute_error: number; route_seen_in_training: boolean; source_url: string }
type Backtest = { status: 'EXPLORATORY_BACKTEST' | 'INSUFFICIENT_DATA'; reason?: string; source?: string; unit?: string; dataset_hash?: string; date_resolution?: string; publication_time_available?: boolean; training_rule?: string; model_selection?: string; limitations?: string[]; data_summary?: { rows: number; mean: number; median: number; minimum: number; maximum: number; period: string[]; observed_months: string[]; routes: number; histogram: { from: number; to: number; count: number }[] }; folds?: { target_month: string; train_rows: number; test_rows: number; train_months: string[]; gap_months_since_last_observation: number; routes_in_train: number; routes_in_test: number; unseen_routes_in_test: number }[]; metrics?: Record<string, Metric>; predictions?: Point[] }
const modelNames = ['RLM', 'SVR', 'MLP', 'BASELINE'] as const
type ModelName = typeof modelNames[number]
const emptyRoutes: RouteOption[] = []
const fmt = (value: number | null | undefined, digits = 2) => value == null ? '—' : new Intl.NumberFormat('pt-BR', { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(value)
const money = (value: number | null | undefined) => value == null ? '—' : `R$ ${fmt(value)}`

export function HistoricalAnalysis() {
  const catalog = useResource<Catalog>('/intelligence/experiments/catalog')
  const experiments = useResource<{ model_version: string; trained_at: string; selected_by_validation_only: string; models: Record<string, { test: Metric }> }[]>('/intelligence/experiments/history')
  const sourceStatus = useResource<{ status: string; missing: string[]; reason?: string }>('/intelligence/experiments/source-status')
  const [dateFrom, setDateFrom] = useState(''), [dateTo, setDateTo] = useState('')
  const [originKey, setOriginKey] = useState(''), [destinationKey, setDestinationKey] = useState('')
  const [distanceMin, setDistanceMin] = useState(''), [distanceMax, setDistanceMax] = useState('')
  const [model, setModel] = useState<ModelName>('RLM')
  const [result, setResult] = useState<Backtest>(), [busy, setBusy] = useState(false), [error, setError] = useState('')
  const activeController = useRef<AbortController | null>(null)
  useEffect(() => () => activeController.current?.abort(), [])
  const routes = catalog.data?.routes ?? emptyRoutes
  const origins = useMemo(() => [...new Map(routes.map(route => [`${route.origin_city}|${route.origin_state}`, route])).values()], [routes])
  const destinations = useMemo(() => {
    const subset = originKey ? routes.filter(route => `${route.origin_city}|${route.origin_state}` === originKey) : routes
    return [...new Map(subset.map(route => [`${route.destination_city}|${route.destination_state}`, route])).values()]
  }, [routes, originKey])
  const selectedRoute = routes.find(route => `${route.origin_city}|${route.origin_state}` === originKey && `${route.destination_city}|${route.destination_state}` === destinationKey)
  const selectedRows = (result?.predictions ?? []).filter(row => row.model === model)
  const latestExperiment = experiments.data?.[0]
  const errorBins = useMemo(() => {
    if (!selectedRows.length) return []
    const errors = selectedRows.map(row => row.error)
    const min = Math.min(...errors), max = Math.max(...errors), width = (max - min || 1) / 8
    const bins = Array.from({ length: 8 }, (_, index) => ({ from: min + index * width, to: min + (index + 1) * width, count: 0 }))
    errors.forEach(error => { bins[Math.min(Math.floor((error - min) / width), bins.length - 1)].count++ })
    return bins
  }, [selectedRows])
  const run = async () => {
    if (dateFrom && dateTo && dateFrom > dateTo) { setError('A competência inicial precisa ser anterior ou igual à final.'); return }
    if (distanceMin && distanceMax && Number(distanceMin) > Number(distanceMax)) { setError('A distância mínima não pode superar a distância máxima.'); return }
    activeController.current?.abort()
    const controller = new AbortController(); activeController.current = controller
    const params = new URLSearchParams()
    if (dateFrom) params.set('date_from', dateFrom)
    if (dateTo) params.set('date_to', dateTo)
    const [originCity, originState] = originKey ? originKey.split('|') : ['', '']
    const [destinationCity, destinationState] = destinationKey ? destinationKey.split('|') : ['', '']
    if (originCity) params.set('origin_city', originCity)
    if (originState) params.set('origin_state', originState)
    if (destinationCity) params.set('destination_city', destinationCity)
    if (destinationState) params.set('destination_state', destinationState)
    if (distanceMin) params.set('distance_min', distanceMin)
    if (distanceMax) params.set('distance_max', distanceMax)
    setBusy(true); setError('')
    try {
      const payload = await request<Backtest>(`/intelligence/experiments/backtest${params.size ? `?${params}` : ''}`, undefined, 'GET', controller.signal)
      setResult(payload)
    } catch (cause) { if (!controller.signal.aborted) setError(errorMessage(cause)) }
    finally { if (!controller.signal.aborted) setBusy(false) }
  }
  const exportCsv = () => {
    if (!selectedRows.length) return
    const columns: (keyof Point)[] = ['date', 'route_key', 'distance_km', 'actual', 'predicted', 'error', 'absolute_error', 'route_seen_in_training', 'source_url']
    const csv = [columns.join(','), ...selectedRows.map(row => columns.map(column => `"${String(row[column]).replaceAll('"', '""')}"`).join(','))].join('\r\n')
    const url = URL.createObjectURL(new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' }))
    const anchor = document.createElement('a'); anchor.href = url; anchor.download = `proa-backtest-${model.toLowerCase()}.csv`; anchor.click(); URL.revokeObjectURL(url)
  }
  return <section className="intel-analytics" aria-labelledby="historical-title">
    <header className="intel-section-heading"><div><span className="intel-eyebrow">CENTRAL DE INTELIGÊNCIA</span><h2 id="historical-title">Análise histórica e backtesting</h2><p>Experimento reproduzível sobre observações mensais reais da CONAB; não é cotação operacional.</p></div></header>
    <nav className="intel-section-nav" aria-label="Navegação da análise"><a href="#intel-overview">Visão geral</a><a href="#intel-backtest">Histórico e backtesting</a><a href="#intel-models">Comparação de modelos</a><a href="#intel-quality">Importação e qualidade</a><a href="#intel-experiments">Experimentos registrados</a></nav>
    {catalog.loading && <Loading title="Validando base histórica revisada" compact />}
    {catalog.error && <div className="intel-alert" role="alert">Base histórica indisponível. {sourceStatus.data?.status === 'MISSING_FILES' ? `Fontes ausentes: ${sourceStatus.data.missing.join(', ')}.` : sourceStatus.data?.status === 'INVALID' ? sourceStatus.data.reason : 'Confira a disponibilidade das fontes.'} Consulte a documentação do projeto para restaurar a base. <Button type="button" variant="outline" onClick={() => { catalog.reload(); sourceStatus.reload() }}>Tentar novamente</Button></div>}
    {catalog.data && <>
      <div className="intel-kpis" id="intel-overview">
        <MetricCard label="Observações válidas" value={catalog.data.records.toLocaleString('pt-BR')} detail={`${catalog.data.rejected_records} rejeitadas na validação`} />
        <MetricCard label="Competências observadas" value={String(catalog.data.observed_months.length)} detail={`${catalog.data.period[0]} a ${catalog.data.period[1]}`} />
        <MetricCard label="Rotas na base" value={String(catalog.data.routes.length)} detail="Município e UF validados" />
        <MetricCard label="Previsão operacional" value="Indisponível" detail="Nenhum modelo promovido" tone="muted" />
      </div>
      {latestExperiment && <div className="intel-metric-grid" aria-label="Métricas do experimento registrado">
        <MetricCard label="Modelo selecionado na validação" value={latestExperiment.selected_by_validation_only} detail="Menor MAE de validação; desempate pelo RMSE" />
        <MetricCard label="MAE no teste" value={`${money(latestExperiment.models[latestExperiment.selected_by_validation_only]?.test.MAE)}/t`} detail="Erro absoluto médio, não é preço previsto" />
        <MetricCard label="RMSE no teste" value={`${money(latestExperiment.models[latestExperiment.selected_by_validation_only]?.test.RMSE)}/t`} detail="Erro do modelo na amostra de teste" />
        <MetricCard label="Validação operacional" value="Bloqueada" detail="Dados insuficientes para previsão de operações" tone="muted" />
      </div>}
      <details className="quote-panel intel-data-quality" id="intel-quality"><summary>Qualidade, procedência e cobertura da base</summary><p><strong>{catalog.data.source}</strong> • Unidade: {catalog.data.unit} • {catalog.data.observation_unit}. Revisão de procedência em {catalog.data.provenance_reviewed_on ?? 'data não informada'}.</p><p>{catalog.data.source_documents ?? 0} documentos oficiais revisados • UFs cobertas: {catalog.data.covered_states?.join(', ') || 'não informadas'} • Produtos: {catalog.data.product_coverage ?? 'não informado'}.</p><p>Competências mensais disponíveis: {catalog.data.observed_months.join(', ')}. Lacunas: {catalog.data.missing_months.join(', ') || 'nenhuma no intervalo coberto'}. A frequência da pesquisa é esparsa; não representa viagens realizadas.</p><p>{catalog.data.rejected_records} linhas rejeitadas. {Object.entries(catalog.data.rejection_reasons ?? {}).map(([reason, count]) => `${reason}: ${count}`).join(' • ') || 'Sem rejeições.'}</p><p>Hash SHA-256 da base validada: <code>{catalog.data.dataset_hash}</code></p><ul>{(catalog.data.source_urls ?? []).slice(0, 5).map(url => <li key={url}><a href={url} target="_blank" rel="noreferrer">Abrir publicação CONAB consultada</a></li>)}</ul></details>
      <div className="intel-backtest-layout" id="intel-backtest">
        <form className="quote-panel intel-filters" onChange={() => { activeController.current?.abort(); setBusy(false); setResult(undefined); setError('') }} onSubmit={event => { event.preventDefault(); void run() }}>
          <div><h3>Testar previsões com dados passados</h3><p className="quote-caption">Escolha o recorte. Em cada teste, o método aprende apenas com competências anteriores e é avaliado na seguinte.</p></div>
          <div className="intel-filter-grid">
            <Field label="Competência inicial"><select value={dateFrom} onChange={event => setDateFrom(event.target.value)}><option value="">Todas as disponíveis</option>{catalog.data.observed_months.map(month => <option key={month} value={month}>{month}</option>)}</select></Field>
            <Field label="Competência final"><select value={dateTo} onChange={event => setDateTo(event.target.value)}><option value="">Todas as disponíveis</option>{catalog.data.observed_months.map(month => <option key={month} value={month}>{month}</option>)}</select></Field>
            <Field label="Local de embarque (histórico)"><select value={originKey} onChange={event => { setOriginKey(event.target.value); setDestinationKey('') }}><option value="">Todas as origens</option>{origins.map(route => { const key = `${route.origin_city}|${route.origin_state}`; const count = routes.filter(item => `${item.origin_city}|${item.origin_state}` === key).length; return <option key={key} value={key}>{route.origin_city}/{route.origin_state} • {count} rotas na base</option> })}</select></Field>
            <Field label="Local de entrega (histórico)"><select value={destinationKey} onChange={event => setDestinationKey(event.target.value)}><option value="">Todos os destinos</option>{destinations.map(route => { const key = `${route.destination_city}|${route.destination_state}`; const detail = route.observations == null ? '' : ` • ${route.observations} obs. / ${route.competencies} competências${route.supports_backtest ? '' : ' • histórico insuficiente'}`; return <option key={key} value={key}>{route.destination_city}/{route.destination_state}{detail}</option> })}</select></Field>
            <Field label="Distância mínima (km)" type="number" min={catalog.data.distance_range_km[0]} max={catalog.data.distance_range_km[1]} value={distanceMin} onChange={event => setDistanceMin(event.target.value)} placeholder={String(catalog.data.distance_range_km[0])} />
            <Field label="Distância máxima (km)" type="number" min={catalog.data.distance_range_km[0]} max={catalog.data.distance_range_km[1]} value={distanceMax} onChange={event => setDistanceMax(event.target.value)} placeholder={String(catalog.data.distance_range_km[1])} />
          </div>
          <p className="quote-caption">A fonte não informa {catalog.data.unavailable_attributes.filter(item => item !== 'publication_timestamp').join(', ')}. O sistema não preenche essas informações. Para uma rota específica, o resultado pode informar insuficiência de histórico; as seleções refletem somente rotas publicadas na base.</p>
          {selectedRoute && !selectedRoute.supports_backtest && <p className="intel-empty" role="status">Esta rota tem {selectedRoute.observations ?? 0} observações em {selectedRoute.competencies ?? 0} competências. Isso não alcança o mínimo do experimento por rota; a consulta informará insuficiência de histórico, sem estimativa artificial.</p>}
          <Button type="submit" disabled={busy || catalog.loading}>{busy ? 'Analisando dados anteriores…' : 'Executar análise histórica'}</Button>
          {error && <p role="alert" className="intel-alert">{error}</p>}
        </form>
        <aside className="quote-panel intel-horizon-panel"><span className="intel-eyebrow">HORIZONTES FUTUROS</span><h3>Previsão não habilitada</h3><p>{catalog.data.forecast_horizons.reason}</p><div className="intel-horizon-chips">{['7d', '15d', '30d', '60d', '90d', '3m', '6m', '12m', '18m', '24m'].map(item => <span key={item} aria-disabled="true">{item}</span>)}</div><p className="quote-caption">A interface não extrapola a última competência nem chama cenário hipotético de previsão.</p></aside>
      </div>
      {result?.status === 'INSUFFICIENT_DATA' && <div className="intel-empty" role="status"><strong>Dados insuficientes para esses filtros</strong><p>{result.reason}</p></div>}
      {result?.status === 'EXPLORATORY_BACKTEST' && result.data_summary && result.metrics && <>
        <section className="quote-panel intel-results-head"><div><span className="intel-eyebrow">RESULTADOS REPRODUZÍVEIS</span><h3>Backtest temporal expansivo</h3><p>{result.data_summary.rows} observações • {result.data_summary.routes} rotas • {result.data_summary.period.join(' a ')} • {result.folds?.length ?? 0} competências avaliadas</p></div><div className="intel-actions"><Field label="Modelo exibido"><select value={model} onChange={event => setModel(event.target.value as ModelName)}>{modelNames.map(name => <option key={name} value={name}>{name === 'BASELINE' ? 'Baseline mediana' : name}</option>)}</select></Field><Button variant="outline" type="button" onClick={exportCsv} disabled={!selectedRows.length}>Exportar CSV</Button></div></section>
        <div className="intel-metric-grid intel-history-summary"><MetricCard label="Média histórica filtrada" value={money(result.data_summary.mean)} detail="R$/t observado na fonte CONAB" /><MetricCard label="Mediana histórica" value={money(result.data_summary.median)} detail="R$/t observado na fonte CONAB" /><MetricCard label="Faixa observada" value={`${money(result.data_summary.minimum)} – ${money(result.data_summary.maximum)}`} detail="Mínimo e máximo, sem extrapolação" /></div>
        <div className="intel-metric-grid">{(['MAE', 'RMSE', 'MAPE', 'R2'] as const).map(metric => <MetricCard key={metric} label={{ MAE: 'Erro médio em reais', RMSE: 'Erro com maior peso para diferenças grandes', MAPE: 'Erro percentual médio', R2: 'Variação explicada (R²)' }[metric]} value={metric === 'MAPE' && result.metrics?.[model][metric] != null ? `${fmt(result.metrics[model][metric])}%` : metric === 'R2' ? fmt(result.metrics?.[model][metric], 4) : money(result.metrics?.[model][metric])} detail={`${result.metrics?.[model].rows ?? 0} estimativas avaliadas • ${metric === 'MAE' ? 'diferença absoluta média por tonelada' : metric === 'RMSE' ? 'penaliza mais os erros grandes' : metric === 'MAPE' ? 'não definida se houver valor real zero' : 'não indica causalidade nem garante acerto futuro'}`} />)}</div>
        <div className="intel-chart-grid" id="intel-models">
          <ChartPanel title="Valor observado e estimado (R$/t)" description="Média não ponderada dos preços CONAB em cada competência avaliada; pontos levam às linhas e publicações usadas."><TimeSeries rows={selectedRows} /></ChartPanel>
          <ChartPanel title="Erro médio em cada competência (R$/t)" description="Diferença absoluta média entre valor observado e estimado na competência testada."><ErrorSeries rows={selectedRows} /></ChartPanel>
          <ChartPanel title="Comparação entre métodos" description="RLM, SVR e MLP são comparados nas mesmas previsões avaliadas. Diferenças exploratórias não promovem um método para operação."><ModelBars metrics={result.metrics} /></ChartPanel>
          <ChartPanel title="Distribuição dos preços históricos" description={`Observações filtradas em ${catalog.data.unit}.`}><Histogram bins={result.data_summary.histogram} /></ChartPanel>
          <ChartPanel title="Distribuição dos erros" description="Estimado menos observado, em R$/t; cada barra mostra a frequência dos erros no backtest."><Histogram bins={errorBins} label="Distribuição dos erros" /></ChartPanel>
        </div>
        <section className="quote-panel intel-folds"><h3>Partições e rastreabilidade</h3><p>{result.training_rule} {result.model_selection}</p><div className="experiment-table-scroll"><table><thead><tr><th>Competência testada</th><th>Treino</th><th>Competências anteriores</th><th>Lacuna</th><th>Rotas novas</th></tr></thead><tbody>{result.folds?.map(fold => <tr key={fold.target_month}><td>{fold.target_month}</td><td>{fold.train_rows} linhas</td><td>{fold.train_months.length}</td><td>{fold.gap_months_since_last_observation} meses</td><td>{fold.unseen_routes_in_test}/{fold.routes_in_test}</td></tr>)}</tbody></table></div><details><summary>Limitações metodológicas</summary><ul>{result.limitations?.map(item => <li key={item}>{item}</li>)}</ul><p>Identificador do dataset: <code>{result.dataset_hash}</code></p><p>Não há comparação numérica direta com ANTT: faltam enquadramento, eixos e cobertura normativa correspondente para essas observações.</p></details></section>
        <section className="quote-panel intel-folds"><h3>Observações usadas e origem</h3><p>Os pontos abaixo são as observações realmente avaliadas e mantêm o vínculo com a publicação de origem.</p><div className="experiment-table-scroll"><table><thead><tr><th>Competência</th><th>Rota</th><th>Distância</th><th>Observado (R$/t)</th><th>Estimado (R$/t)</th><th>Erro absoluto</th><th>Fonte</th></tr></thead><tbody>{selectedRows.slice(0, 100).map((point, index) => <tr key={`${point.date}-${point.route_key}-${index}`}><td>{point.date}</td><td>{point.route_key}</td><td>{fmt(point.distance_km)} km</td><td>{money(point.actual)}</td><td>{money(point.predicted)}</td><td>{money(point.absolute_error)}</td><td><a href={point.source_url} target="_blank" rel="noreferrer">CONAB</a></td></tr>)}</tbody></table></div>{selectedRows.length > 100 && <p className="quote-caption">A tabela exibe as primeiras 100 linhas; a exportação CSV inclui {selectedRows.length} previsões.</p>}</section>
      </>}
    </>}
    <section className="quote-panel intel-folds" id="intel-experiments"><h3>Experimentos registrados</h3>{experiments.loading ? <Loading title="Carregando experimentos" compact /> : experiments.error ? <p role="alert">Não foi possível consultar os experimentos.</p> : !experiments.data?.length ? <p>Nenhum experimento registrado neste servidor.</p> : experiments.data.map(experiment => <details key={experiment.model_version}><summary>{experiment.model_version} • {experiment.trained_at} • selecionado na validação: {experiment.selected_by_validation_only}</summary><div className="experiment-table-scroll"><table><thead><tr><th>Modelo</th><th>MAE (R$/t)</th><th>RMSE (R$/t)</th><th>MAPE</th><th>R²</th></tr></thead><tbody>{Object.entries(experiment.models).map(([name, metrics]) => <tr key={name}><td>{name}</td><td>{fmt(metrics.test.MAE)}</td><td>{fmt(metrics.test.RMSE)}</td><td>{fmt(metrics.test.MAPE)}%</td><td>{fmt(metrics.test.R2, 4)}</td></tr>)}</tbody></table></div></details>)}</section>
  </section>
}

function MetricCard({ label, value, detail, tone }: { label: string; value: string; detail: string; tone?: 'muted' }) { return <article className={`intel-metric-card${tone ? ' muted' : ''}`}><span>{label}</span><strong>{value}</strong><small>{detail}</small></article> }
function ChartPanel({ title, description, children }: { title: string; description: string; children: ReactNode }) { return <section className="quote-panel intel-chart-panel"><h3>{title}</h3><p className="quote-caption">{description}</p>{children}</section> }
function chartPoints(values: number[], width = 680, height = 220, pad = 32, minValue?: number, maxValue?: number) {
  const min = minValue ?? Math.min(...values), max = maxValue ?? Math.max(...values), range = max - min || 1
  return values.map((value, index) => ({ x: pad + index * (width - pad * 2) / Math.max(values.length - 1, 1), y: height - pad - (value - min) * (height - pad * 2) / range }))
}
function TimeSeries({ rows }: { rows: Point[] }) {
  const series = Object.values(rows.reduce<Record<string, { month: string; actual: number[]; predicted: number[] }>>((acc, row) => { const value = acc[row.date] ??= { month: row.date, actual: [], predicted: [] }; value.actual.push(row.actual); value.predicted.push(row.predicted); return acc }, {})).sort((a, b) => a.month.localeCompare(b.month))
  if (!series.length) return <p className="intel-empty-inline">Sem pontos avaliáveis.</p>
  const actual = series.map(item => item.actual.reduce((a, b) => a + b, 0) / item.actual.length), predicted = series.map(item => item.predicted.reduce((a, b) => a + b, 0) / item.predicted.length)
  const low = Math.min(...actual, ...predicted), high = Math.max(...actual, ...predicted)
  const a = chartPoints(actual, 680, 220, 32, low, high), b = chartPoints(predicted, 680, 220, 32, low, high)
  const polyline = (points: { x: number; y: number }[]) => points.map(point => `${point.x},${point.y}`).join(' ')
  return <><svg className="intel-chart" viewBox="0 0 680 220" role="img" aria-label="Série mensal dos preços reais e estimados em reais por tonelada"><title>Preço observado e estimado em R$/t por competência</title>{[0, 1, 2, 3].map(i => <line key={i} x1="32" x2="648" y1={32 + i * 52} y2={32 + i * 52} className="chart-gridline" />)}<polyline points={polyline(a)} className="chart-line actual" /><polyline points={polyline(b)} className="chart-line predicted" />{a.map((point, index) => <circle key={series[index].month} cx={point.x} cy={point.y} r="3" className="chart-dot actual"><title>{series[index].month}: observado R$ {fmt(actual[index])}/t</title></circle>)}{b.map((point, index) => <circle key={series[index].month} cx={point.x} cy={point.y} r="3" className="chart-dot predicted"><title>{series[index].month}: estimado R$ {fmt(predicted[index])}/t</title></circle>)}<text x="32" y="212">{series[0].month}</text><text x="648" y="212" textAnchor="end">{series.at(-1)?.month}</text><text x="32" y="18">R$/t</text></svg><div className="intel-category-legend"><span><i />Preço observado</span><span><i className="predicted" />Estimativa avaliada</span></div></>
}
function ErrorSeries({ rows }: { rows: Point[] }) {
  const series = Object.values(rows.reduce<Record<string, { date: string; errors: number[] }>>((acc, row) => { const value = acc[row.date] ??= { date: row.date, errors: [] }; value.errors.push(row.absolute_error); return acc }, {})).sort((a, b) => a.date.localeCompare(b.date))
  if (!series.length) return <p className="intel-empty-inline">Sem pontos avaliáveis.</p>
  const values = series.map(item => item.errors.reduce((a, b) => a + b, 0) / item.errors.length), points = chartPoints(values)
  return <svg className="intel-chart" viewBox="0 0 680 220" role="img" aria-label="Erro absoluto por competência em reais por tonelada"><title>Erro absoluto médio em R$/t por competência</title>{[0, 1, 2, 3].map(i => <line key={i} x1="32" x2="648" y1={32 + i * 52} y2={32 + i * 52} className="chart-gridline" />)}<polyline points={points.map(point => `${point.x},${point.y}`).join(' ')} className="chart-line error" />{points.map((point, index) => <circle key={series[index].date} cx={point.x} cy={point.y} r="3" className="chart-dot error"><title>{series[index].date}: R$ {fmt(values[index])}/t</title></circle>)}<text x="32" y="18">R$/t</text><text x="32" y="212">{series[0].date}</text><text x="648" y="212" textAnchor="end">{series.at(-1)?.date}</text></svg>
}
function ModelBars({ metrics }: { metrics: Record<string, Metric> }) { const maximum = Math.max(...modelNames.map(name => metrics[name]?.MAE ?? 0), 1); return <div className="intel-bars">{modelNames.map(name => <div key={name} className="intel-bar-row"><span>{name === 'BASELINE' ? 'Baseline' : name}</span><div><i style={{ width: `${(metrics[name]?.MAE ?? 0) / maximum * 100}%` }} /></div><strong>MAE {money(metrics[name]?.MAE)}</strong><small>RMSE {money(metrics[name]?.RMSE)} · R² {fmt(metrics[name]?.R2, 3)}</small></div>)}</div> }
function Histogram({ bins, label = "Distribuicao de precos" }: { bins: { from: number; to: number; count: number }[]; label?: string }) { const maximum = Math.max(...bins.map(item => item.count), 1); return <div className="intel-histogram" role="img" aria-label={label}><div>{bins.map((bin, index) => <div className="histogram-column" key={index} title={`${money(bin.from)}–${money(bin.to)}: ${bin.count} observações`}><i style={{ height: `${bin.count / maximum * 100}%` }} /><small>{Math.round(bin.from)}</small></div>)}</div><p>Preço observado (R$/t) · altura = quantidade de registros</p></div> }
