import { useEffect, useMemo, useRef, useState } from 'react'
import { Button } from '../../components/ui/Button'
import { Loading } from '../../components/feedback/Loading'
import { Field } from '../quotation/ui'
import { errorMessage, request, useResource } from '../quotation/api'

type Metrics = { MAE: number; RMSE: number; MAPE: number; R2: number | null; rows: number }
type SurveyRoute = {
  route_id: string; origin_id: string; origin_city: string; origin_state: string
  destination_city: string; destination_state: string; reference_month: string
  target_month: string; reference_available_at: string; last_price_brl_t: number; reported_distance_km: number
  observations: number; source_url: string; source_page: number; test_metrics: Metrics
}
type Catalog = {
  status: 'READY' | 'UNAVAILABLE'; message: string; model_version: string | null
  dataset_version: string | null; source: string | null; selected_model: string | null
  reference_month: string | null; target_month: string | null; records: number
  historical_routes: number; months: string[]; routes: SurveyRoute[]
  models: Record<string, { validation: Metrics; test: Metrics }>; limitations: string[]
}
type Estimate = {
  status: 'ESTIMATED' | 'OUT_OF_COVERAGE' | 'UNAVAILABLE'; message: string
  price_brl_t: number | null; selected_model: string | null; model_version: string | null
  route: SurveyRoute | null; test_metrics: Metrics | null
}
const names: Record<string, string> = { BASELINE: 'Persistência (último mês)', RLM: 'Regressão linear múltipla', SVR: 'SVR', MLP: 'Rede neural MLP' }
const currency = (value: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value)
const number = (value: number | null) => value === null ? '—' : value.toLocaleString('pt-BR', { maximumFractionDigits: 2 })

export function MarketEstimatePanel() {
  const catalog = useResource<Catalog>('/intelligence/market-estimates/catalog')
  const [origin, setOrigin] = useState(''), [routeId, setRouteId] = useState('')
  const [result, setResult] = useState<Estimate>(), [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const controller = useRef<AbortController | null>(null)
  useEffect(() => () => controller.current?.abort(), [])
  const data = catalog.data
  const routes = useMemo(() => data?.routes ?? [], [data?.routes])
  const origins = useMemo(() => [...new Map(routes.map(route => [route.origin_id, route])).values()], [routes])
  const selected = routes.find(route => route.route_id === routeId)
  function invalidate() { controller.current?.abort(); setBusy(false); setResult(undefined); setError('') }
  async function calculate() {
    if (!selected || !data?.target_month) return
    invalidate()
    const pending = new AbortController(); controller.current = pending
    setBusy(true)
    try {
      const response = await request<Estimate>('/intelligence/market-estimates', { route_id: selected.route_id, target_month: data.target_month }, 'POST', pending.signal)
      if (!pending.signal.aborted && controller.current === pending) setResult(response)
    } catch (cause) { if (!pending.signal.aborted) setError(errorMessage(cause)) }
    finally { if (!pending.signal.aborted) setBusy(false) }
  }
  return <section className="intel-market quote-panel" aria-labelledby="market-estimate-title">
    <header className="intel-section-heading"><div><span className="intel-eyebrow">ESTIMATIVA MENSAL • CONAB</span><h2 id="market-estimate-title">Estimar a pesquisa de frete por rota</h2><p>Estimativa do preço por tonelada na próxima competência pesquisada. A consulta considera somente rotas e meses cobertos pelos dados.</p></div></header>
    {catalog.loading && <Loading compact title="Carregando modelo mensal e cobertura" />}
    {(catalog.error || data?.status === 'UNAVAILABLE') && <div className="intel-alert" role="alert"><p>{catalog.error ?? data?.message}</p><Button type="button" variant="outline" onClick={() => { invalidate(); catalog.reload() }}>Tentar novamente</Button></div>}
    {data?.status === 'READY' && <>
      <div className="intel-market-layout">
        <form onSubmit={event => { event.preventDefault(); void calculate() }} onChange={invalidate} className="intel-market-form">
          <div className="intel-filter-grid">
            <Field label="Origem da pesquisa"><select required value={origin} onChange={event => { setOrigin(event.target.value); setRouteId('') }}><option value="">Selecione uma origem coberta</option>{origins.map(route => <option key={route.origin_id} value={route.origin_id}>{route.origin_city}/{route.origin_state}</option>)}</select></Field>
            <Field label="Destino da pesquisa"><select required value={routeId} disabled={!origin} onChange={event => setRouteId(event.target.value)}><option value="">Selecione o destino</option>{routes.filter(route => route.origin_id === origin).map(route => <option key={route.route_id} value={route.route_id}>{route.destination_city}/{route.destination_state}</option>)}</select></Field>
            <Field label="Última competência observada" value={data.reference_month ?? ''} readOnly />
            <Field label="Competência estimada" value={data.target_month ?? ''} readOnly />
          </div>
          {selected && <p className="quote-caption">Referência publicada: {currency(selected.last_price_brl_t)}/t em {selected.reference_month}. Documento/revisão disponível em {selected.reference_available_at.slice(0, 10)}. {selected.observations} observações desta rota. Distância informada pela fonte: {number(selected.reported_distance_km)} km.</p>}
          <p className="quote-caption">Produto, embalagem, volume, veículo e eixos não são considerados nesta estimativa. Para essas características é necessário histórico operacional correspondente.</p>
          <Button type="submit" disabled={!selected || busy}>{busy ? 'Estimando…' : 'Estimar pesquisa mensal'}</Button>
          {error && <p role="alert" className="intel-alert">{error}</p>}
        </form>
        <div className="intel-market-result" aria-live="polite" aria-atomic="true">
          {result?.status === 'ESTIMATED' && result.price_brl_t !== null && result.route ? <>
            <span className="intel-eyebrow">PESQUISA DE PREÇOS • R$/t</span>
            <h3>{result.route.origin_city}/{result.route.origin_state} → {result.route.destination_city}/{result.route.destination_state}</h3>
            <strong className="intel-market-price" data-testid="market-estimate-price">{currency(result.price_brl_t)}<small>/t</small></strong>
            <p>Competência estimada: <strong>{result.route.target_month}</strong>. Referência observada: {result.route.reference_month}.</p>
            <p className="quote-caption">Referência documental disponível em {result.route.reference_available_at.slice(0, 10)}. A estimativa pode ocorrer durante o mês alvo; não representa 30 dias de antecedência.</p>
            <p>Método: {names[result.selected_model ?? ''] ?? result.selected_model}. {result.selected_model === 'BASELINE' && 'O último preço mensal é mantido; esse método obteve o menor erro na validação.'}</p>
            {result.test_metrics && <p>Erro absoluto médio no teste temporal: {currency(result.test_metrics.MAE)}/t em {result.test_metrics.rows} observações. Esse erro não é uma faixa de confiança.</p>}
            <a href={`${result.route.source_url}#page=${result.route.source_page}`} target="_blank" rel="noreferrer">Consultar boletim original • página {result.route.source_page}</a>
          </> : <p>{result?.message ?? 'Selecione uma rota para consultar a estimativa mensal. Ao alterar os parâmetros, o resultado será limpo.'}</p>}
        </div>
      </div>
      <details className="intel-data-quality"><summary>Cobertura, desempenho e limitações da estimativa</summary>
        <p>{routes.length} rotas disponíveis para {data.target_month}. Base histórica: {data.records.toLocaleString('pt-BR')} observações em {data.historical_routes} rotas e {data.months.length} competências ({data.months[0]} a {data.months.at(-1)}).</p>
        <p>Modelo escolhido pelo menor erro de validação: <strong>{names[data.selected_model ?? ''] ?? data.selected_model}</strong>. As métricas abaixo usam o modelo ajustado apenas no treino. O artefato de consulta foi reajustado depois com os pares mensais disponíveis.</p>
        <div className="experiment-table-scroll"><table><caption>Comparação temporal em rotas já observadas — erros em R$/t</caption><thead><tr><th>Método</th><th>MAE validação</th><th>MAE teste</th><th>RMSE teste</th><th>MAPE teste</th><th>R² teste</th><th>Observações teste</th></tr></thead><tbody>{Object.entries(data.models).map(([model, metrics]) => <tr key={model}><th scope="row">{names[model] ?? model}{model === data.selected_model ? ' • selecionado' : ''}</th><td>{number(metrics.validation.MAE)}</td><td>{number(metrics.test.MAE)}</td><td>{number(metrics.test.RMSE)}</td><td>{number(metrics.test.MAPE)}%</td><td>{number(metrics.test.R2)}</td><td>{metrics.test.rows}</td></tr>)}</tbody></table></div>
        <ul>{data.limitations.map(limitation => <li key={limitation}>{limitation}</li>)}</ul>
        <p>Fonte: {data.source}. Versão: <code>{data.model_version}</code>. SHA-256 da base: <code>{data.dataset_version}</code>.</p>
      </details>
    </>}
  </section>
}
