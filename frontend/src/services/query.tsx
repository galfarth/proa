import { useEffect, useState, type ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ApiError } from './api'
import { apiEvents, API_MUTATION_EVENT } from './apiEvents'

export function AppQueryProvider({ children }: { children: ReactNode }) {
  const [client] = useState(() => new QueryClient({ defaultOptions: { queries: {
    staleTime: 30_000,
    gcTime: 5 * 60_000,
    refetchOnWindowFocus: false,
    retry: (attempt, error) => !(error instanceof ApiError && error.status < 500) && attempt < 1,
  }, mutations: { retry: false } } }))
  useEffect(() => {
    const invalidate = () => { void client.invalidateQueries() }
    apiEvents.addEventListener(API_MUTATION_EVENT, invalidate)
    return () => apiEvents.removeEventListener(API_MUTATION_EVENT, invalidate)
  }, [client])
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>
}
