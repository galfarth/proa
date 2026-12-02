import { lazy, Suspense } from 'react'
import { Loading } from '../../components/feedback/Loading'

const Intelligence = lazy(() => import('./IntelligencePage').then(module => ({ default: module.IntelligencePage })))
const Predictive = lazy(() => import('./predictive/PredictivePage').then(module => ({ default: module.PredictivePage })))
const Prospecting = lazy(() => import('./ProspectingPage').then(module => ({ default: module.ProspectingPage })))

export function IntelligencePage({ floor = false }: { floor?: boolean }) {
  return <Suspense fallback={<Loading title="Abrindo Inteligência" />}><Intelligence floor={floor} /></Suspense>
}

export function PredictivePage() {
  return <Suspense fallback={<Loading title="Abrindo análise preditiva" />}><Predictive /></Suspense>
}

export function ProspectingPage() {
  return <Suspense fallback={<Loading title="Abrindo prospecção" />}><Prospecting /></Suspense>
}
