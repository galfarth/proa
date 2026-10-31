import { useCallback, useEffect, useState } from 'react'
import { apiRequest, ApiError } from '../../services/api'
export async function request<T>(path: string, body?: unknown, method = 'POST', signal?: AbortSignal): Promise<T> {
  const response = await apiRequest(path, body === undefined ? { signal } : { method, signal, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  return response.json() as Promise<T>
}
export function errorMessage(error: unknown) {
  if (error instanceof DOMException && error.name === 'TimeoutError') return 'A API demorou para responder. Tente novamente.'
  if (error instanceof ApiError) return ({ 502: 'A API está temporariamente indisponível. Tente novamente.', 503: 'A API está temporariamente indisponível. Tente novamente.', 504: 'A API demorou para responder. Tente novamente.', 401: 'Sua sessão expirou. Entre novamente.', 403: 'Você não tem permissão para esta operação.', 404: 'Registro não encontrado ou indisponível para seu perfil.', 409: 'O registro mudou ou já existe. Atualize a página antes de continuar.', 422: 'Confira os campos, os prazos e os vínculos selecionados.' } as Record<number, string>)[error.status] ?? 'Não foi possível concluir. Tente novamente.'
  return 'Não foi possível conectar à API. Tente novamente.'
}
export function useResource<T>(path: string | null) {
  const [state, setState] = useState<{ path: string | null; data?: T; error?: string }>({ path: null })
  const [version, setVersion] = useState(0)
  const reload = useCallback(() => setVersion(v => v + 1), [])
  useEffect(() => {
    if (!path) return
    const controller = new AbortController()
    request<T>(path, undefined, undefined, controller.signal).then(data => setState({ path, data })).catch(error => { if (!controller.signal.aborted) setState({ path, error: errorMessage(error) }) })
    return () => controller.abort()
  }, [path, version])
  return { data: state.path === path ? state.data : undefined, error: state.path === path ? state.error : undefined, loading: !!path && (state.path !== path || (!state.data && !state.error)), reload }
}
