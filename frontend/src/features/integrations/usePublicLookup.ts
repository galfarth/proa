import { useQuery } from '@tanstack/react-query'
import { apiRequest, ApiError } from '../../services/api'
import { useAuth } from '../auth/hooks/useAuth'
import { useDebouncedValue } from '../master-data/useDebouncedValue'

export type LookupData = { provider: string; postal_code: string; street: string; district: string; city: string; state: string; legal_name: string; trade_name: string; number: string; complement: string; tax_id: string; contact_phone?: string; contact_email?: string }
export function usePublicLookup(kind: 'postal-code' | 'cnpj', value: string, valid: boolean, enabled: boolean) {
  const { profile } = useAuth()
  const settled = useDebouncedValue(value, 400)
  return useQuery<LookupData>({
    queryKey: ['public-lookup', profile?.id, kind, value, enabled],
    enabled: enabled && valid && !!profile && value === settled,
    staleTime: kind === 'postal-code' ? 86400000 : 3600000,
    gcTime: 300000, retry: false, refetchOnWindowFocus: false, networkMode: 'always',
    queryFn: async ({ signal }) => (await apiRequest(`/integrations/${kind}/${encodeURIComponent(value)}`, { signal })).json(),
  })
}
export function lookupError(error: Error) {
  if (error instanceof ApiError) {
    if (error.status === 404) return 'Cadastro não encontrado. Preencha manualmente.'
    if (error.status === 429) return 'Limite de consultas atingido. Aguarde ou preencha manualmente.'
    if (error.status === 422) return 'Confira o código informado. Você pode preencher manualmente.'
  }
  return 'Consulta indisponível ou sem conexão. Preencha manualmente; seus dados foram preservados.'
}
