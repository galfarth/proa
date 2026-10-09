import './Loading.css'
export function Loading({ title = 'Carregando', message = 'Aguarde um instante.', compact = false }: { title?: string; message?: string; compact?: boolean }) {
  return <div className={`proa-loading${compact ? ' proa-loading--compact' : ''}`} role="status" aria-live="polite" aria-busy="true"><span className="proa-loading__orbit" aria-hidden="true"><span /></span><div><strong>{title}</strong><p>{message}</p></div></div>
}
