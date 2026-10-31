import { lazy, Suspense } from 'react'
import { Loading } from '../../components/feedback/Loading'

const Intelligence = lazy(() => import('./IntelligencePage').then(module => ({ default: module.IntelligencePage })))
const Prospecting = lazy(() => import('./ProspectingPage').then(module => ({ default: module.ProspectingPage })))

export function IntelligencePage({ floor = false }: { floor?: boolean }) {
  return <Suspense fallback={<Loading title="Abrindo Inteligência" />}><Intelligence floor={floor} /></Suspense>
}

export function ProspectingPage() {
  return <Suspense fallback={<Loading title="Abrindo prospecção" />}><Prospecting /></Suspense>
}
