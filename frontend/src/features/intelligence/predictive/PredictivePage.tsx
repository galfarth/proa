import { useRef, type KeyboardEvent } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Heading } from '../../quotation/ui'
import { useResource } from '../../quotation/api'
import { HistoricalAnalysis } from '../HistoricalAnalysis'
import { IntelligencePage } from '../IntelligencePage'
import type { PredictionResult } from '../IntelligenceResults'
import { RouteEstimates } from './RouteEstimates'
import '../../quotation/quotation.css'
import '../intelligence.css'
import './predictive.css'

type View = 'routes' | 'validation' | 'operation'

export function PredictivePage() {
  const [params, setParams] = useSearchParams()
  // The per-operation form only exists once a model is promoted for operations.
  const operation = useResource<PredictionResult>('/intelligence/predictions/status')
  const views: [View, string][] = [
    ['routes', 'Estimativas por rota'],
    ['validation', 'Validação do modelo'],
    ...(operation.data?.status === 'READY' ? [['operation', 'Estimar operação'] as [View, string]] : []),
  ]
  const requested = params.get('view')
  const view: View = views.find(([key]) => key === requested)?.[0] ?? 'routes'
  const tabs = useRef<(HTMLButtonElement | null)[]>([])

  function open(next: View) {
    setParams(next === 'routes' ? {} : { view: next }, { replace: true })
  }
  function onKeyDown(event: KeyboardEvent, index: number) {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0
    if (!step) return
    event.preventDefault()
    const next = (index + step + views.length) % views.length
    open(views[next][0])
    tabs.current[next]?.focus()
  }

  return <section className="quote-page intelligence-page predictive-page">
    <Heading title="Análise preditiva de fretes" subtitle="Antecipe o preço do frete por tonelada nas rotas monitoradas e veja como o modelo foi validado.">
      <Link className="button button--outline" to="/app/intelligence/antt">Simular piso ANTT</Link>
      <Link className="button button--primary" to="/app/intelligence/prospecting">Prospecção</Link>
    </Heading>
    <div className="predictive-tabs" role="tablist" aria-label="Visões da análise preditiva">
      {views.map(([key, label], index) => <button
        key={key}
        ref={element => { tabs.current[index] = element }}
        type="button"
        role="tab"
        id={`predictive-tab-${key}`}
        aria-selected={view === key}
        aria-controls={`predictive-view-${key}`}
        tabIndex={view === key ? 0 : -1}
        onClick={() => open(key)}
        onKeyDown={event => onKeyDown(event, index)}
      >{label}</button>)}
    </div>
    <div role="tabpanel" id={`predictive-view-${view}`} aria-labelledby={`predictive-tab-${view}`} className="predictive-view">
      {view === 'routes' && <RouteEstimates onOpenValidation={() => open('validation')} />}
      {view === 'validation' && <HistoricalAnalysis />}
      {view === 'operation' && <IntelligencePage embedded />}
    </div>
  </section>
}
