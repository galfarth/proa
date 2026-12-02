import type { ReactNode } from 'react'
import { ResourceState } from '../../components/feedback/ResourceState'
import { MaterialField } from '../../components/forms/MaterialField'

/** Shared building blocks so every registry (cadastro) page looks and behaves the same. */

export function RegistryToolbar({ search, onSearch, placeholder = 'Código ou nome', active, onActive }: {
  search: string
  onSearch: (value: string) => void
  placeholder?: string
  active?: string
  onActive?: (value: string) => void
}) {
  return <div className="md-toolbar">
    <MaterialField label={<>Buscar cadastro</>}><input type="search" value={search} placeholder={placeholder} onChange={event => onSearch(event.target.value)} /></MaterialField>
    {onActive && <MaterialField label={<>Situação</>}><select aria-label="Situação" value={active} onChange={event => onActive(event.target.value)}><option value="true">Ativos</option><option value="false">Inativos</option><option value="">Todos</option></select></MaterialField>}
  </div>
}

export function ActiveBadge({ active }: { active: boolean }) {
  return <span className={`md-badge${active ? ' md-badge--active' : ''}`}>{active ? 'Ativo' : 'Inativo'}</span>
}

export function RegistryPagination({ total, page, pageSize, onPage }: { total: number; page: number; pageSize: number; onPage: (page: number) => void }) {
  return <div className="md-pagination">
    <span>{total} registro(s)</span>
    <button type="button" disabled={page === 1} onClick={() => onPage(page - 1)}>Anterior</button>
    <span>Página {page}</span>
    <button type="button" disabled={page * pageSize >= total} onClick={() => onPage(page + 1)}>Próxima</button>
  </div>
}

/** Loading, error (with retry) and empty states, then the table itself. */
export function RegistryBody({ loading, error, empty, searching, onRetry, children }: {
  loading: boolean
  error?: string | null
  empty: boolean
  searching: boolean
  onRetry: () => void
  children: ReactNode
}) {
  if (loading) return <ResourceState loading />
  if (error) return <p role="alert" className="md-state">{error} <button type="button" onClick={onRetry}>Tentar novamente</button></p>
  if (empty) return <p className="md-state" role="status">{searching ? 'Nenhum resultado para a busca.' : 'Nenhum cadastro encontrado.'}</p>
  return <div className="md-table-scroll">{children}</div>
}
