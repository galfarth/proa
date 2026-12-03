import { useIsFetching } from '@tanstack/react-query'
import './RefreshIndicator.css'

/**
 * Shown while a list keeps its previous rows on screen waiting for the new
 * ones (after sorting, filtering or changing page). The rows are dimmed.
 */
export function RefreshIndicator() {
  const refreshing = useIsFetching({ predicate: query => query.observers.some(observer => observer.getCurrentResult().isPlaceholderData) })
  if (!refreshing) return null
  return <div className="refresh-indicator" role="status"><span className="refresh-indicator__spinner" aria-hidden="true" />Atualizando a lista…</div>
}
