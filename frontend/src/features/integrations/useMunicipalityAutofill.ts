import { useEffect, useRef } from 'react'
import { useQuery } from '@tanstack/react-query'
import { request } from '../quotation/api'
import type { Municipality } from '../intelligence/MunicipalitySelect'

const normalize = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLocaleLowerCase('pt-BR')
type Props = { city: string; state: string; code: string; automatic: boolean; enabled: boolean; applyAuto: (values: Record<string, unknown>, source: string) => void; clearAuto: (source: string) => void }

export function useMunicipalityAutofill({ city, state, code, automatic, enabled, applyAuto, clearAuto }: Props) {
  const uf = state.trim().toUpperCase()
  const key = `${normalize(city)}:${uf}`
  const previous = useRef(key)
  const lookup = useQuery({
    queryKey: ['address-municipality', city, state],
    enabled: enabled && city.length >= 2 && /^[A-Z]{2}$/.test(uf) && !code,
    queryFn: ({ signal }) => request<{ items: { ibge_code: string; name: string; state: string }[] }>(`/integrations/municipalities?query=${encodeURIComponent(city)}&state=${uf}`, undefined, undefined, signal),
    staleTime: 86400000, retry: false,
  })
  const matches = lookup.data?.items.filter(item => normalize(item.name) === normalize(city) && item.state === uf && /^\d{7}$/.test(item.ibge_code)) ?? []
  const match = matches.length === 1 ? matches[0] : undefined
  useEffect(() => {
    if (previous.current !== key) { previous.current = key; clearAuto('IBGE') }
    if (enabled && !code && match) applyAuto({ ibge_code: match.ibge_code }, 'IBGE')
  }, [key, code, enabled, match, applyAuto, clearAuto])
  const municipality: Municipality | undefined = enabled && city && state && code && (!automatic || match?.ibge_code === code)
    ? { id: code, code: `IBGE-${code}`, ibge_code: code, city, state: uf, name: `${city}/${uf}`, is_active: true } : undefined
  return { municipality, resolving: lookup.isFetching, error: lookup.error }
}
