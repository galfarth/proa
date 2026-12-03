import { useQuery } from '@tanstack/react-query'
import { apiRequest, ApiError } from '../../services/api'
import { useOrganization } from '../organization/useOrganization'
import { useAuth } from '../auth/hooks/useAuth'
export async function request<T>(path: string, body?: unknown, method = 'POST', signal?: AbortSignal): Promise<T> {
  const response = await apiRequest(path, body === undefined ? { signal } : { method, signal, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  return response.json() as Promise<T>
}
export function errorMessage(error: unknown) {
  if (error instanceof DOMException && error.name === 'TimeoutError') return 'A API demorou para responder. Tente novamente.'
  if (error instanceof ApiError) return ({ 502: 'A API está temporariamente indisponível. Tente novamente.', 503: 'A API está temporariamente indisponível. Tente novamente.', 504: 'A API demorou para responder. Tente novamente.', 401: 'Sua sessão expirou. Entre novamente.', 403: 'Você não tem permissão para esta operação.', 404: 'Registro não encontrado ou indisponível para seu perfil.', 409: 'O registro mudou ou já existe. Atualize a página antes de continuar.', 422: 'Confira os campos, os prazos e os vínculos selecionados.' } as Record<number, string>)[error.status] ?? 'Não foi possível concluir. Tente novamente.'
  return 'Não foi possível conectar à API. Tente novamente.'
}
/** Splits a list path into its sorted column and everything but order and page. */
function splitSort(path: unknown) {
  const [base, search] = String(path).split('?')
  const params = new URLSearchParams(search)
  const sort = params.get('sort') ?? ''
  params.delete('sort'); params.delete('page')
  return { sort, list: `${base}?${params}` }
}

export function useResource<T>(path: string | null) {
  const { profile } = useAuth()
  const { scopeKey } = useOrganization()
  const query = useQuery<T>({
    queryKey: ['resource', profile?.id, scopeKey, path],
    enabled: !!path && !!profile,
    queryFn: ({ signal }) => request<T>(path!, undefined, undefined, signal),
    // Share simultaneous reads and short back-navigation. Successful writes
    // invalidate this cache; the API still authorizes every network request.
    staleTime: 15_000,
    // Sorting a column reloads the list without swapping the table for a spinner.
    placeholderData: (previous, query) => {
      const [, owner, scope, last] = query?.queryKey ?? []
      if (owner !== profile?.id || scope !== scopeKey) return undefined
      const before = splitSort(last), now = splitSort(path)
      return before.list === now.list && before.sort !== now.sort ? previous : undefined
    },
    retry: false,
  })
  return {
    data: path ? query.data : undefined,
    error: path && query.error ? errorMessage(query.error) : undefined,
    loading: !!path && query.isPending,
    reload: () => { if (path) void query.refetch() },
  }
}
