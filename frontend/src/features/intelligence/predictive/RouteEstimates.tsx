import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { Loading } from '../../../components/feedback/Loading'
import { Button } from '../../../components/ui/Button'
import { useResource } from '../../quotation/api'
import { brl, integer, modelNames, modelShortNames, monthLabel, monthRange } from './format'
import type { MarketOverview, SurveyRoute } from './types'

const normalize = (value: string) => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('pt-BR')
const routeName = (route: SurveyRoute) => `${route.origin_city}/${route.origin_state} → ${route.destination_city}/${route.destination_state}`

function trend(estimate: number, reference: number) {
  const change = reference > 0 ? (estimate / reference - 1) * 100 : 0
  if (Math.abs(change) < 0.5) return { tone: 'stable', label: 'Estável' }
  const amount = `${Math.abs(change).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`
  return change > 0 ? { tone: 'up', label: `Alta de ${amount}` } : { tone: 'down', label: `Queda de ${amount}` }
}

export function RouteEstimates({ onOpenValidation }: { onOpenValidation: () => void }) {
  const overview = useResource<MarketOverview>('/intelligence/market-estimates/overview')
  const [query, setQuery] = useState('')
  const data = overview.data
  const estimates = useMemo(() => {
    const term = normalize(query.trim())
    const rows = data?.estimates ?? []
    return term ? rows.filter(item => normalize(routeName(item.route)).includes(term)) : rows
  }, [data?.estimates, query])

  if (overview.loading) return <Loading title="Calculando estimativas das rotas monitoradas" />
  if (overview.error || !data || data.status !== 'READY') {
    return <div className="intel-alert predictive-alert" role="alert">
      <p>{overview.error ?? data?.message ?? 'A estimativa mensal não está disponível.'}</p>
      <Button type="button" variant="outline" onClick={overview.reload}>Tentar novamente</Button>
    </div>
  }

  const selected = data.selected_model ?? ''
  const selectedTest = data.models[selected]?.test
  const testPeriod = monthRange(data.test_months)
  const ranking = Object.entries(data.models).sort((left, right) => left[1].test.MAE - right[1].test.MAE)
  const worstMae = Math.max(...ranking.map(([, metrics]) => metrics.test.MAE), 1)
  const machineLearning = ranking.filter(([name]) => name !== 'BASELINE').map(([name]) => modelShortNames[name] ?? name)

  return <>
    <div className="predictive-kpis">
      <article className="predictive-kpi">
        <span>Rotas monitoradas</span>
        <strong>{data.estimates.length}</strong>
        <small>Estimadas para {monthLabel(data.target_month)}</small>
      </article>
      <article className="predictive-kpi predictive-kpi--blue">
        <span>Erro médio no teste</span>
        <strong>{selectedTest ? `${brl(selectedTest.MAE)}/t` : '—'}</strong>
        <small>{selectedTest ? (testPeriod ? <>{selectedTest.rows} previsões em <span className="predictive-kpi__keep">{testPeriod}</span></> : `${selectedTest.rows} previsões avaliadas`) : 'Sem métrica registrada'}</small>
      </article>
      <article className="predictive-kpi predictive-kpi--green">
        <span>Base histórica</span>
        <strong>{integer(data.records)}</strong>
        <small>observações em {data.months.length} competências{data.supervised_samples != null && <> · <span className="predictive-kpi__keep">{integer(data.supervised_samples)} usadas no modelo</span></>}</small>
      </article>
      <article className="predictive-kpi predictive-kpi--amber">
        <span>Método selecionado</span>
        <strong>{modelShortNames[selected] ?? selected}</strong>
        <small>Menor erro na validação</small>
      </article>
    </div>

    <div className="predictive-grid">
      <section className="predictive-panel" aria-labelledby="monitored-routes-title">
        <header className="predictive-panel__head">
          <div>
            <h2 id="monitored-routes-title">Rotas monitoradas</h2>
            <p>Preço estimado do frete por tonelada para {monthLabel(data.target_month)}, com base na pesquisa CONAB de {monthLabel(data.reference_month)}.</p>
          </div>
          <label className="predictive-search">
            <span className="sr-only">Filtrar rotas por cidade ou UF</span>
            <input type="search" placeholder="Filtrar por cidade ou UF" value={query} onChange={event => setQuery(event.target.value)} />
          </label>
        </header>
        {estimates.length ? <ul className="predictive-routes">
          {estimates.map(({ route, price_brl_t }) => {
            const direction = trend(price_brl_t, route.last_price_brl_t)
            return <li key={route.route_id} className="predictive-route">
              <div className="predictive-route__name">
                <strong>{routeName(route)}</strong>
                <small>{integer(Math.round(route.reported_distance_km))} km • {route.observations} observações • <a href={`${route.source_url}#page=${route.source_page}`} target="_blank" rel="noreferrer">boletim CONAB, p. {route.source_page}</a></small>
              </div>
              <div className="predictive-route__price">
                <strong data-testid="route-estimate-price">{brl(price_brl_t)}<small>/t</small></strong>
                <small>{monthLabel(route.reference_month)}: {brl(route.last_price_brl_t)}/t</small>
              </div>
              <span className={`predictive-trend predictive-trend--${direction.tone}`}>{direction.label}</span>
            </li>
          })}
        </ul> : <p className="predictive-empty" role="status">Nenhuma rota corresponde a “{query}”.</p>}
      </section>

      <aside className="predictive-panel predictive-side" aria-labelledby="model-performance-title">
        <h2 id="model-performance-title">Desempenho dos modelos</h2>
        <p className="predictive-caption">Erro médio absoluto no teste temporal, em R$/t. Quanto menor, melhor.</p>
        <ul className="predictive-bars" aria-label="Erro médio por método">
          {ranking.map(([name, metrics]) => <li key={name} className={name === selected ? 'is-selected' : undefined}>
            <span>{modelShortNames[name] ?? name}{name === selected && <em>selecionado</em>}</span>
            <span className="predictive-bars__track" aria-hidden="true"><i style={{ width: `${(metrics.test.MAE / worstMae) * 100}%` }} /></span>
            <strong>{brl(metrics.test.MAE)}</strong>
          </li>)}
        </ul>
        {selected === 'BASELINE' && machineLearning.length > 0 && <p className="predictive-insight">
          Repetir o preço do último mês errou menos que {new Intl.ListFormat('pt-BR', { type: 'conjunction' }).format(machineLearning)}. Os preços mensais da pesquisa variam pouco entre competências, e o PROA mantém o método mais simples quando ele é o mais preciso.
        </p>}
        <div className="predictive-method">
          <span className="intel-eyebrow">METODOLOGIA</span>
          <h3>Estimativa apoia a decisão, não substitui a cotação</h3>
          <ul>
            <li>Fonte: {data.source ?? 'CONAB'} ({monthLabel(data.months[0])} a {monthLabel(data.months.at(-1))}).</li>
            <li>Validação temporal: o modelo aprende com meses anteriores e é avaliado nos seguintes.</li>
            <li>Não considera produto, volume, veículo ou eixos. O piso ANTT é uma referência regulatória separada.</li>
          </ul>
          <div className="predictive-method__actions">
            <Button type="button" variant="outline" onClick={onOpenValidation}>Ver histórico e backtesting</Button>
            <Link to="/app/intelligence/antt">Simular piso ANTT →</Link>
          </div>
          {data.limitations.length > 0 && <details>
            <summary>Limitações declaradas ({data.limitations.length})</summary>
            <ul>{data.limitations.map(item => <li key={item}>{item}</li>)}</ul>
            <p>Modelo: {modelNames[selected] ?? selected} • versão <code>{data.model_version}</code></p>
          </details>}
        </div>
      </aside>
    </div>
  </>
}
