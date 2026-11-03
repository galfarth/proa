import { supabase } from './supabase'
import { requestSignal } from './requestSignal'
import { apiEvents, API_MUTATION_EVENT } from './apiEvents'

const baseUrl = (import.meta.env.VITE_API_BASE_URL ?? '/api/v1').replace(/\/$/, '')

export class ApiError extends Error {
  readonly status: number
  readonly fieldErrors: Record<string,string>
  readonly detail?: string
  constructor(status: number, fieldErrors: Record<string, string> = {}, detail?: string) {
    super(`API request failed (${status})`)
    this.status = status
    this.fieldErrors = fieldErrors
    this.detail = detail
  }
}

type ApiOptions = RequestInit & { accessToken?: string }

/** Only relative API paths: never send a bearer token to an arbitrary URL. */
export async function apiRequest(path: string, options: ApiOptions = {}): Promise<Response> {
  if (/^[a-z]+:/i.test(path) || path.startsWith('//')) throw new Error('Invalid API path')
  const { accessToken, ...requestOptions } = options
  let token = accessToken
  if (!token && supabase) {
    const { data, error } = await supabase.auth.getSession()
    if (error) throw new ApiError(401)
    token = data.session?.access_token
  }
  if (!token) throw new ApiError(401)
  const headers = new Headers(requestOptions.headers)
  headers.set('Authorization', `Bearer ${token}`)
  const response = await fetch(`${baseUrl}/${path.replace(/^\/+/, '')}`, {
    ...requestOptions, headers, cache: 'no-store', redirect: 'error',
    signal: requestSignal(requestOptions.signal),
  })
  if (!response.ok) {
    const fields: Record<string,string> = {}
    let detail: string | undefined
    if (response.status === 409 || response.status === 422) {
      const body: unknown = await response.clone().json().catch(() => null)
      if (body && typeof body === 'object' && 'detail' in body && typeof body.detail === 'string' && body.detail.trim().length <= 500) {
        detail = body.detail.trim() || undefined
      }
      if (response.status === 422 && body && typeof body === 'object' && 'detail' in body && Array.isArray(body.detail)) {
        for (const item of body.detail) {
          if (item && Array.isArray(item.loc) && typeof item.msg === 'string') {
            const key = item.loc.filter((part: unknown) => typeof part === 'string' && part !== 'body').join('.')
            fields[key] = item.type === 'missing' ? 'Preencha este campo.' : item.msg.startsWith('Value error, ') ? item.msg.slice(13) : 'Valor inválido. Confira o formato e os limites deste campo.'
          }
        }
      }
    }
    throw new ApiError(response.status, fields, detail)
  }
  if (!['GET', 'HEAD', 'OPTIONS'].includes((requestOptions.method ?? 'GET').toUpperCase())) {
    apiEvents.dispatchEvent(new Event(API_MUTATION_EVENT))
  }
  return response
}
