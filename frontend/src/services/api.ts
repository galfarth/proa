const baseUrl = (import.meta.env.VITE_API_BASE_URL ?? '/api/v1').replace(/\/$/, '')

/** Returns a Response so callers validate domain payloads in their own modules. */
export async function apiRequest(path: string, options?: RequestInit): Promise<Response> {
  const response = await fetch(`${baseUrl}/${path.replace(/^\/+/, '')}`, options)
  if (!response.ok) {
    throw new Error(`API request failed (${response.status})`)
  }
  return response
}
