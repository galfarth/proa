import { Loading } from '../../../components/feedback/Loading'
import { useEffect, useRef, useState } from 'react'
import { Button } from '../../../components/ui/Button'
import { normalizeCnpj, normalizePostalCode, validCnpj, validPostalCode } from '../../integrations/identifiers'
import { lookupError, usePublicLookup } from '../../integrations/usePublicLookup'
import type { FieldsProps } from './fields'

export function AddressLookup({ values, applyAuto }: FieldsProps) {
  const cep = normalizePostalCode(String(values.postal_code ?? ''))
  const tax = normalizeCnpj(String(values.tax_id ?? ''))
  const brazil = String(values.country ?? 'BR').toUpperCase() === 'BR'
  const postal = usePublicLookup('postal-code', cep, validPostalCode(cep), brazil)
  const company = usePublicLookup('cnpj', tax, validCnpj(tax), brazil)
  const applied = useRef('')
  const [accepted, setAccepted] = useState('')
  useEffect(() => {
    const key = `${cep}:${postal.dataUpdatedAt}`
    if (!brazil || !postal.data || applied.current === key || postal.data.postal_code !== cep) return
    applied.current = key
    const { street, district, city, state } = postal.data
    applyAuto?.({ street, district, city, state }, 'CEP')
  }, [postal.data, postal.dataUpdatedAt, cep, brazil, applyAuto])
  if (!brazil) return null
  const data = company.data?.tax_id === tax ? company.data : undefined
  return <div className="md-autofill">
    {postal.isFetching && <Loading compact title="Consultando CEP…" message="" />}<p className="md-caption" role="status">{postal.isFetching ? '' : postal.error ? lookupError(postal.error) : postal.data ? `Endereço consultado via ${postal.data.provider}. Campos preenchidos permanecem editáveis; alterações manuais foram preservadas.` : cep && !validPostalCode(cep) ? 'Informe um CEP brasileiro completo de 8 dígitos para consultar.' : 'Ao completar o CEP, consultaremos o endereço. Número e complemento são manuais.'}</p>
    {postal.error && <Button variant="outline" disabled={postal.isFetching} onClick={() => { void postal.refetch() }}>Consultar CEP novamente</Button>}
    {tax.length >= 14 && !validCnpj(tax) && <p className="md-caption">CNPJ inválido para consulta. Confira os dígitos; os campos continuam disponíveis.</p>}
    {company.isFetching && <Loading compact title="Consultando CNPJ…" message="" />}
    {company.error && <p className="md-caption" role="status">CNPJ: {lookupError(company.error)}</p>}
    {company.error && <Button variant="outline" disabled={company.isFetching} onClick={() => { void company.refetch() }}>Consultar CNPJ novamente</Button>}
    {data && <div className="md-lookup-preview"><strong>Dados sugeridos pelo CNPJ</strong><p>{data.legal_name}{data.trade_name ? ` • ${data.trade_name}` : ''}</p><p>{[data.street, data.number, data.complement, data.district, data.city, data.state, data.postal_code].filter(Boolean).join(' • ')}</p>
      <p className="md-caption">Revise os dados. O nome fantasia (ou razão social) pode sugerir o nome do local. Campos existentes e alterações manuais serão preservados.</p>
      <Button variant="outline" disabled={accepted === tax} onClick={() => {
        const { postal_code, street, number, complement, district, city, state } = data
        applyAuto?.({ name: data.trade_name || data.legal_name, postal_code, street, number, complement, district, city, state }, 'CNPJ')
        setAccepted(tax)
      }}>{accepted === tax ? 'Sugestões aplicadas — revise antes de salvar' : 'Aplicar sugestões aos campos disponíveis'}</Button>
    </div>}
  </div>
}
