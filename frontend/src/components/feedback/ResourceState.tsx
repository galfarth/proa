import type { ReactNode } from 'react'
import { Loading } from './Loading'
import { Button } from '../ui/Button'
import { AppIcon } from '../ui/AppIcon'
export function ResourceState({ loading, error, retry, children }: { loading?: boolean; error?: string; retry?: () => void; children?: ReactNode }) {
  if (loading) return <div className="proa-skeleton" role="status" aria-busy="true"><Loading title="Carregando dados" message="Atualizando sua operação." compact />{[0, 1, 2, 3].map(i => <div key={i} className="proa-skeleton__row"><span /><span /><span /></div>)}</div>
  return <div className={`quote-state proa-resource-state${error ? ' proa-resource-state--error' : ''}`} role={error ? 'alert' : 'status'}><span className="proa-resource-state__icon" aria-hidden="true"><AppIcon name={error ? 'issues' : 'documents'} /></span><p>{error ?? children}</p>{retry && <Button variant="outline" onClick={retry}>{error ? 'Tentar novamente' : 'Atualizar'}</Button>}</div>
}
