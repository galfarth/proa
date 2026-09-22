import { supabase } from './supabase'

const baseUrl = (import.meta.env.VITE_API_BASE_URL ?? '/api/v1').replace(/\/$/, '')

export class ApiError extends Error {
  readonly status: number
  constructor(status: number) {
    super(`API request failed (${status})`)
    this.status = status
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
    signal: requestOptions.signal ? AbortSignal.any([requestOptions.signal, AbortSignal.timeout(10000)]) : AbortSignal.timeout(10000),
  })
  if (!response.ok) throw new ApiError(response.status)
  return response
}
