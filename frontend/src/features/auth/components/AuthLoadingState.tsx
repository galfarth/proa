import { useEffect } from 'react'
import { StatePanel } from '../../../components/feedback/StatePanel'

type AuthLoadingStateProps = { onComplete?: () => void; durationMs?: number }

export function AuthLoadingState({ onComplete, durationMs = 900 }: AuthLoadingStateProps) {
  useEffect(() => {
    if (!onComplete) return
    const timeout = window.setTimeout(onComplete, durationMs)
    return () => window.clearTimeout(timeout)
  }, [durationMs, onComplete])
  return <StatePanel type="loading" title="Carregando dados" message="Isso deve levar apenas alguns segundos." />
}
