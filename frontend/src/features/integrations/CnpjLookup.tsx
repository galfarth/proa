import { useEffect, useRef } from 'react'
import { Loading } from '../../components/feedback/Loading'
import { Button } from '../../components/ui/Button'
import { normalizeCnpj, validCnpj } from './identifiers'
import { lookupError, usePublicLookup, type LookupData } from './usePublicLookup'

type Props = { value: string; enabled?: boolean; onResolved: (data: LookupData) => void; onKeyChange?: () => void }

/** Suggestions are local form state. Saving remains an explicit domain action. */
export function CnpjLookup({ value, enabled = true, onResolved, onKeyChange }: Props) {
  const tax = normalizeCnpj(value)
  const lookup = usePublicLookup('cnpj', tax, validCnpj(tax), enabled)
  const applied = useRef('')
  const previous = useRef(`${enabled}:${tax}`)
  useEffect(() => {
    const identity = `${enabled}:${tax}`
    if (previous.current !== identity) { previous.current = identity; applied.current = ''; onKeyChange?.() }
    const key = `${identity}:${lookup.dataUpdatedAt}`
    if (!enabled || !validCnpj(tax) || lookup.data?.tax_id !== tax || applied.current === key) return
    applied.current = key
    onResolved(lookup.data)
  }, [tax, enabled, lookup.data, lookup.dataUpdatedAt, onResolved, onKeyChange])
  if (!enabled) return null
  const data = validCnpj(tax) && lookup.data?.tax_id === tax ? lookup.data : undefined
  return <div className="md-autofill">
    {tax.length >= 14 && !validCnpj(tax) && <p className="md-caption">CNPJ inválido para consulta. Confira os dígitos; os campos continuam disponíveis.</p>}
    {lookup.isFetching && <Loading compact title="Consultando CNPJ…" message="" />}
    {lookup.error && <><p className="md-caption" role="status">CNPJ: {lookupError(lookup.error)}</p><Button variant="outline" disabled={lookup.isFetching} onClick={() => void lookup.refetch()}>Consultar CNPJ novamente</Button></>}
    {data && <div className="md-lookup-preview"><strong>Dados sugeridos pelo CNPJ</strong><p>{data.legal_name}{data.trade_name ? ` • ${data.trade_name}` : ''}</p><p>{[data.street, data.number, data.complement, data.district, data.city, data.state, data.postal_code].filter(Boolean).join(' • ')}</p><p className="md-caption" role="status">Campos disponíveis preenchidos automaticamente. Alterações manuais e dados existentes foram preservados. Revise antes de salvar.</p></div>}
  </div>
}
