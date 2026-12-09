import { SortableHead } from '../../../components/ui/SortableHead'
import { useSortedRows } from '../../../hooks/useSortedRows'
import { useState } from 'react'
import { DataChart } from '../../../components/charts/DataChart'
import { Loading } from '../../../components/feedback/Loading'
import { Button } from '../../../components/ui/Button'
import { useResource } from '../../quotation/api'
import { brl, integer, modelShortNames, monthLabel, monthRange, routeName } from './format'
import { RoutePicker } from './RoutePicker'
import type { HistoryRoutes, RouteHistoryData } from './types'

const MODELS = ['BASELINE', 'RLM', 'SVR', 'MLP'] as const
const percent = (value: number | null) => value == null ? '—' : `${value > 0 ? '+' : ''}${value.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`
const signed = (value: number) => `${value > 0 ? '+ ' : value < 0 ? '− ' : ''}${brl(Math.abs(value))}`
const tone = (value: number | null) => value == null || Math.abs(value) < 0.5 ? '' : value > 0 ? ' route-history__change--up' : ' route-history__change--down'
const shortMonth = (month: string) => monthLabel(month).replace('/20', '/')

/** Route history and the frozen out-of-sample test of the model that serves the estimates. */
export function RouteHistory() {
  const listing = useResource<HistoryRoutes>('/intelligence/market-estimates/history')
  const [chosen, setChosen] = useState('')
  const routes = listing.data?.routes ?? []
  // Opens on a route that has an estimate and was evaluated in the test months.
  const initial = routes.find(route => route.covered && route.backtested) ?? routes.find(route => route.covered) ?? routes[0]
  const routeId = chosen && routes.some(route => route.route_id === chosen) ? chosen : initial?.route_id ?? ''
  const detail = useResource<RouteHistoryData>(routeId ? `/intelligence/market-estimates/history/${encodeURIComponent(routeId)}` : null)

  if (listing.loading) return <Loading title="Carregando o histórico das rotas monitoradas" />
  if (listing.error || listing.data?.status !== 'READY') return <div className="intel-alert predictive-alert" role="alert">
    <p>{listing.error ?? listing.data?.message ?? 'O histórico não está disponível.'}</p>
    <Button type="button" variant="outline" onClick={listing.reload}>Tentar novamente</Button>
  </div>

  return <section className="route-history" aria-labelledby="history-title">
    <header className="predictive-panel__head">
      <div>
        <h2 id="history-title">Análise histórica e backtesting</h2>
        <p>Escolha uma rota para ver o histórico de preços da CONAB e comparar o que o PROA previu com o valor publicado.</p>
      </div>
    </header>

    <RoutePicker routes={routes} value={routeId} onChange={setChosen} />

    {detail.loading && <Loading compact title="Carregando a rota" message="" />}
    {detail.error && <div className="intel-alert predictive-alert" role="alert"><p>{detail.error}</p><Button type="button" variant="outline" onClick={detail.reload}>Tentar novamente</Button></div>}
    {detail.data && <RouteDetail data={detail.data} />}
  </section>
}

function RouteDetail({ data }: { data: RouteHistoryData }) {
  const { stats, route } = data
  const selected = data.selected_model
  const selectedName = modelShortNames[selected] ?? selected
  const recent = data.series.slice(-12)
  const testPeriod = monthRange(data.test_months)
  const predicted = new Map(data.backtest.filter(row => row.predictions[selected] != null).map(row => [row.month, row.predictions[selected]]))
  const published = new Map(recent.map(point => [point.month, point.price_brl_t]))
  const chartMonths = [...new Set([...published.keys(), ...predicted.keys()])].sort()
  const results = useSortedRows(
    data.backtest.filter(row => row.predictions[selected] != null).map(row => ({ month: row.month, actual: row.actual, predicted: row.predictions[selected], error: Math.abs(row.predictions[selected] - row.actual) })),
    { month: row => row.month, actual: row => row.actual, predicted: row => row.predicted, error: row => row.error },
  )
  const comparison = useSortedRows(data.backtest, { month: row => row.month, actual: row => row.actual, ...Object.fromEntries(MODELS.map(model => [model, (row: RouteHistoryData['backtest'][number]) => row.predictions[model]])) })
  const publications = useSortedRows([...data.series].reverse(), { month: row => row.month, price: row => row.price_brl_t, source: row => row.source_url })
  const routeError = data.route_metrics[selected]

  return <>
    <div className="predictive-kpis route-history__kpis">
      <article className="predictive-kpi predictive-kpi--blue"><span>Último preço publicado</span><strong>{brl(stats.last_price_brl_t)}/t</strong><small>{monthLabel(stats.last_month)} · {integer(route.reported_distance_km)} km</small></article>
      <article className="predictive-kpi"><span>Variação no mês</span><strong className={`route-history__change${tone(stats.change_1m_pct)}`}>{percent(stats.change_1m_pct)}</strong><small>{stats.change_1m_pct == null ? 'Sem publicação no mês anterior' : 'Em relação ao mês anterior'}</small></article>
      <article className="predictive-kpi predictive-kpi--amber"><span>Faixa histórica</span><strong>{brl(stats.min_brl_t)} – {brl(stats.max_brl_t)}</strong><small>{integer(data.series.length)} meses publicados</small></article>
    </div>

    <section className="predictive-panel" aria-labelledby="history-chart-title">
      <h2 id="history-chart-title">{routeName(route)}</h2>
      <p className="predictive-caption">Preço publicado pela CONAB (R$/t){recent.length < data.series.length ? ` nos últimos ${recent.length} meses com publicação` : ''}.</p>
      <DataChart label={`Histórico de ${routeName(route)}`} axisLabel="Preço (R$/t)" collapseValues
        rows={chartMonths.map(month => ({ label: monthLabel(month), shortLabel: shortMonth(month), values: [published.get(month) ?? null, predicted.get(month) ?? null] }))}
        series={[
          { label: 'Preço publicado (CONAB)', color: '#0872d6', format: value => `${brl(value)}/t` },
          { label: 'Previsão do PROA', color: '#d97706', format: value => `${brl(value)}/t` },
        ]} />
      {predicted.size > 0 && testPeriod && <p className="predictive-caption">Os meses de teste ({testPeriod}) ficaram fora do treino.</p>}
    </section>

    <section className="predictive-panel route-history__backtest" aria-labelledby="backtest-title">
      <h2 id="backtest-title">Backtesting desta rota</h2>
      {!results.rows.length ? <p className="predictive-empty">Esta rota não teve publicação suficiente nos meses de teste. O histórico acima é apenas descritivo.</p> : <>
        <div className="quote-table-wrap"><table className="quote-table route-history__table">
          <SortableHead columns={[['month', 'Mês'], ['actual', 'Publicado'], ['predicted', `Previsto (${selectedName})`], ['error', 'Erro']]} sort={results.sort} onSort={results.onSort} />
          <tbody>{results.rows.map(row => <tr key={row.month}>
            <th scope="row">{monthLabel(row.month)}</th>
            <td>{brl(row.actual)}</td>
            <td>{brl(row.predicted)}</td>
            <td>{brl(row.error)}/t</td>
          </tr>)}</tbody>
          {routeError && <tfoot><tr><th scope="row" colSpan={4}>Erro médio nesta rota: {brl(routeError.MAE)}/t</th></tr></tfoot>}
        </table></div>
        {selected === 'BASELINE' && <p className="predictive-caption">Persistência repete o preço do mês anterior; os outros modelos precisavam errar menos que ela para serem escolhidos.</p>}

        <details className="route-history__compare">
          <summary>Comparar com os outros modelos</summary>
          <div className="quote-table-wrap"><table className="quote-table route-history__table">
            <SortableHead columns={[['month', 'Mês'], ['actual', 'Publicado'], ...MODELS.map(model => [model, `${modelShortNames[model] ?? model}${model === selected ? ' *' : ''}`] as const)]} sort={comparison.sort} onSort={comparison.onSort} />
            <tbody>{comparison.rows.map(row => {
              const errors = MODELS.map(model => row.predictions[model] == null ? Infinity : Math.abs(row.predictions[model] - row.actual))
              const best = Math.min(...errors)
              return <tr key={row.month}>
                <th scope="row">{monthLabel(row.month)}</th>
                <td><strong>{brl(row.actual)}</strong></td>
                {MODELS.map((model, index) => {
                  const value = row.predictions[model]
                  return <td key={model} className={errors[index] === best ? 'route-history__best' : ''}>{value == null ? '—' : <>{brl(value)}<small>{signed(value - row.actual)}</small></>}</td>
                })}
              </tr>
            })}</tbody>
            <tfoot><tr><th scope="row" colSpan={2}>Erro médio na rota</th>{MODELS.map(model => <td key={model}>{data.route_metrics[model] ? <>{brl(data.route_metrics[model].MAE)}<small>{data.route_metrics[model].MAPE.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%</small></> : '—'}</td>)}</tr></tfoot>
          </table></div>
          <p className="predictive-caption">* Modelo selecionado. Em destaque, o menor erro de cada mês.</p>
        </details>
      </>}
    </section>

    <details className="predictive-panel route-history__sources">
      <summary>Ver as {integer(data.series.length)} publicações da rota</summary>
      <div className="quote-table-wrap"><table className="quote-table">
        <SortableHead columns={[['month', 'Competência'], ['price', 'Preço (R$/t)'], ['source', 'Fonte']]} sort={publications.sort} onSort={publications.onSort} />
        <tbody>{publications.rows.map(point => <tr key={point.month}><td>{monthLabel(point.month)}</td><td>{brl(point.price_brl_t)}</td><td><a className="quote-link" href={point.source_url} target="_blank" rel="noreferrer">Boletim CONAB, p. {point.source_page}</a></td></tr>)}</tbody>
      </table></div>
    </details>
  </>
}
