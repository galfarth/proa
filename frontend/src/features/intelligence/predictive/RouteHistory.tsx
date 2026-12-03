import { SortableHead } from '../../../components/ui/SortableHead'
import { useSortedRows } from '../../../hooks/useSortedRows'
import { useMemo, useState } from 'react'
import { DataChart } from '../../../components/charts/DataChart'
import { Loading } from '../../../components/feedback/Loading'
import { Button } from '../../../components/ui/Button'
import { useResource } from '../../quotation/api'
import { brl, integer, modelNames, modelShortNames, monthLabel } from './format'
import type { HistoryRouteOption, HistoryRoutes, RouteHistoryData } from './types'

const MODELS = ['BASELINE', 'RLM', 'SVR', 'MLP'] as const
const normalize = (value: string) => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('pt-BR')
const routeName = (route: Pick<HistoryRouteOption, 'origin_city' | 'origin_state' | 'destination_city' | 'destination_state'>) =>
  `${route.origin_city}/${route.origin_state} → ${route.destination_city}/${route.destination_state}`
const percent = (value: number | null) => value == null ? '—' : `${value > 0 ? '+' : ''}${value.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`
const signed = (value: number) => `${value > 0 ? '+ ' : value < 0 ? '− ' : ''}${brl(Math.abs(value))}`
const tone = (value: number | null) => value == null || Math.abs(value) < 0.5 ? '' : value > 0 ? ' route-history__change--up' : ' route-history__change--down'

/** Route history and the frozen out-of-sample test of the model that serves the estimates. */
export function RouteHistory() {
  const listing = useResource<HistoryRoutes>('/intelligence/market-estimates/history')
  const [query, setQuery] = useState('')
  const [chosen, setChosen] = useState('')
  const routes = useMemo(() => listing.data?.routes ?? [], [listing.data])
  const visible = useMemo(() => {
    const term = normalize(query.trim())
    return term ? routes.filter(route => normalize(routeName(route)).includes(term)) : routes
  }, [routes, query])
  const routeId = chosen && routes.some(route => route.route_id === chosen) ? chosen : routes[0]?.route_id ?? ''
  const detail = useResource<RouteHistoryData>(routeId ? `/intelligence/market-estimates/history/${encodeURIComponent(routeId)}` : null)
  const testMonths = listing.data?.test_months ?? []

  if (listing.loading) return <Loading title="Carregando o histórico das rotas monitoradas" />
  if (listing.error || listing.data?.status !== 'READY') return <div className="intel-alert predictive-alert" role="alert">
    <p>{listing.error ?? listing.data?.message ?? 'O histórico não está disponível.'}</p>
    <Button type="button" variant="outline" onClick={listing.reload}>Tentar novamente</Button>
  </div>

  const groups: [string, HistoryRouteOption[]][] = [
    [`Com estimativa para o próximo mês`, visible.filter(route => route.covered)],
    ['Avaliadas no teste', visible.filter(route => !route.covered && route.backtested)],
    ['Somente histórico', visible.filter(route => !route.covered && !route.backtested)],
  ]

  return <section className="route-history" aria-labelledby="history-title">
    <header className="predictive-panel__head">
      <div>
        <h2 id="history-title">Análise histórica e backtesting</h2>
        <p>Veja como o frete de cada rota evoluiu na pesquisa CONAB e compare o que cada modelo previu com o valor publicado em {testMonths.map(monthLabel).join(', ')}. Esses meses ficaram fora do treino.</p>
      </div>
    </header>

    <div className="route-history__picker">
      <label className="predictive-search"><span className="sr-only">Filtrar rotas</span><input type="search" placeholder="Filtrar por cidade ou UF" value={query} onChange={event => setQuery(event.target.value)} /></label>
      <label className="route-history__select"><span>Rota</span>
        <select aria-label="Rota" value={visible.some(route => route.route_id === routeId) ? routeId : ''} onChange={event => setChosen(event.target.value)}>
          {!visible.some(route => route.route_id === routeId) && <option value="" disabled>{visible.length ? 'Selecione uma rota filtrada' : 'Nenhuma rota encontrada'}</option>}
          {groups.filter(([, items]) => items.length).map(([label, items]) => <optgroup key={label} label={`${label} (${items.length})`}>
            {items.map(route => <option key={route.route_id} value={route.route_id}>{routeName(route)} · {integer(route.observations)} meses</option>)}
          </optgroup>)}
        </select>
      </label>
      <p className="predictive-caption">{integer(routes.length)} rotas na base · {integer(routes.filter(route => route.backtested).length)} avaliadas no teste · {integer(routes.filter(route => route.covered).length)} com estimativa</p>
    </div>

    {detail.loading && <Loading compact title="Carregando a rota" message="" />}
    {detail.error && <div className="intel-alert predictive-alert" role="alert"><p>{detail.error}</p><Button type="button" variant="outline" onClick={detail.reload}>Tentar novamente</Button></div>}
    {detail.data && <RouteDetail data={detail.data} />}
  </section>
}

function RouteDetail({ data }: { data: RouteHistoryData }) {
  const { stats, route } = data
  const selected = data.selected_model
  const recent = data.series.slice(-12)
  const backtest = useSortedRows(data.backtest, { month: row => row.month, actual: row => row.actual, ...Object.fromEntries(MODELS.map(model => [model, (row: RouteHistoryData['backtest'][number]) => row.predictions[model]])) })
  const publications = useSortedRows([...data.series].reverse(), { month: row => row.month, price: row => row.price_brl_t, source: row => row.source_url })
  const ranking = MODELS.filter(model => data.overall_test[model]).sort((a, b) => data.overall_test[a].MAE - data.overall_test[b].MAE)
  return <>
    <div className="predictive-kpis route-history__kpis">
      <article className="predictive-kpi predictive-kpi--blue"><span>Último preço publicado</span><strong>{brl(stats.last_price_brl_t)}/t</strong><small>{monthLabel(stats.last_month)} · {integer(route.reported_distance_km)} km</small></article>
      <article className="predictive-kpi"><span>Variação no mês</span><strong className={`route-history__change${tone(stats.change_1m_pct)}`}>{percent(stats.change_1m_pct)}</strong><small>{stats.change_1m_pct == null ? 'Sem publicação no mês anterior' : 'Em relação ao mês anterior'}</small></article>
      <article className="predictive-kpi"><span>Variação em 12 meses</span><strong className={`route-history__change${tone(stats.change_12m_pct)}`}>{percent(stats.change_12m_pct)}</strong><small>{stats.change_12m_pct == null ? 'Sem publicação há 12 meses' : `Média dos últimos 12: ${brl(stats.mean_last_12_brl_t)}`}</small></article>
      <article className="predictive-kpi predictive-kpi--amber"><span>Faixa histórica</span><strong>{brl(stats.min_brl_t)} – {brl(stats.max_brl_t)}</strong><small>{integer(data.series.length)} meses publicados</small></article>
    </div>

    <div className="predictive-grid">
      <section className="predictive-panel" aria-labelledby="history-chart-title">
        <h2 id="history-chart-title">{routeName(route)}</h2>
        <p className="predictive-caption">Preço publicado pela CONAB (R$/t){recent.length < data.series.length ? ` nos últimos ${recent.length} meses com publicação` : ''}. A comparação com as previsões está em “Backtesting desta rota”.</p>
        <DataChart label={`Histórico de ${routeName(route)}`} axisLabel="Preço (R$/t)"
          rows={recent.map(point => ({ label: monthLabel(point.month), shortLabel: monthLabel(point.month).replace('/20', '/'), values: [point.price_brl_t] }))}
          series={[{ label: 'Preço publicado', color: '#0872d6', format: value => `${brl(value)}/t` }]} />
        {data.covered && <p className="predictive-insight">Esta rota tem estimativa para {monthLabel(data.target_month)} na aba “Estimativas por rota”.</p>}
      </section>

      <aside className="predictive-panel predictive-side" aria-labelledby="history-ranking-title">
        <h2 id="history-ranking-title">Desempenho no teste</h2>
        <p className="predictive-caption">Erro médio (R$/t) de cada modelo em todas as rotas avaliadas, {data.test_months.map(monthLabel).join(', ')}.</p>
        <ol className="route-history__ranking">
          {ranking.map(model => <li key={model} className={model === selected ? 'is-selected' : ''}>
            <span>{modelNames[model] ?? model}{model === selected && <em>Selecionado na validação</em>}</span>
            <strong>{brl(data.overall_test[model].MAE)}</strong>
            <small>{data.overall_test[model].MAPE.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}% · {data.overall_test[model].rows} previsões</small>
          </li>)}
        </ol>
        <p className="predictive-caption">O modelo é escolhido pelo menor erro na validação ({monthLabel(data.reference_month)} é a referência atual); o teste só confirma o resultado.</p>
      </aside>
    </div>

    <section className="predictive-panel route-history__backtest" aria-labelledby="backtest-title">
      <h2 id="backtest-title">Backtesting desta rota</h2>
      {!data.backtest.length ? <p className="predictive-empty">Esta rota não teve publicação suficiente nos meses de teste. O histórico acima é apenas descritivo.</p> : <>
        <p className="predictive-caption">Previsões feitas com dados até o mês anterior, comparadas com o valor publicado. Em destaque, o menor erro de cada mês.</p>
        <div className="quote-table-wrap"><table className="quote-table route-history__table">
          <SortableHead columns={[['month', 'Competência'], ['actual', 'Publicado'], ...MODELS.map(model => [model, `${modelShortNames[model] ?? model}${model === selected ? ' *' : ''}`] as const)]} sort={backtest.sort} onSort={backtest.onSort} />
          <tbody>{backtest.rows.map(row => {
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
        <p className="predictive-caption">* Modelo selecionado. Persistência repete o preço do mês anterior e serve de referência mínima: um modelo só é útil se errar menos que ela.</p>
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
