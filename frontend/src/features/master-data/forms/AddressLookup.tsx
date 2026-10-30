import { Loading } from '../../../components/feedback/Loading'
import { useEffect, useRef } from 'react'
import { Button } from '../../../components/ui/Button'
import { normalizePostalCode, validPostalCode } from '../../integrations/identifiers'
import { lookupError, usePublicLookup } from '../../integrations/usePublicLookup'
import { CnpjLookup } from '../../integrations/CnpjLookup'
import type { FieldsProps } from './fields'

export function AddressLookup({ values, applyAuto, clearAuto, automatic, includeEmail = false }: FieldsProps & { includeEmail?: boolean }) {
  const cep = normalizePostalCode(String(values.postal_code ?? ''))
  const brazil = String(values.country ?? 'BR').toUpperCase() === 'BR'
  const postal = usePublicLookup('postal-code', cep, validPostalCode(cep), brazil)
  const applied = useRef('')
  const previous = useRef(`${brazil}:${cep}`)
  const companyPostal = useRef('')
  useEffect(() => {
    const identity = `${brazil}:${cep}`
    if (previous.current !== identity) {
      previous.current = identity; applied.current = ''; clearAuto?.('CEP')
      if (!brazil) clearAuto?.('CNPJ')
      else if (companyPostal.current && companyPostal.current !== cep) clearAuto?.('CNPJ', ['street', 'number', 'complement', 'district', 'city', 'state'])
    }
    const key = `${identity}:${postal.dataUpdatedAt}`
    if (!brazil || !validPostalCode(cep) || !postal.data || applied.current === key || postal.data.postal_code !== cep) return
    applied.current = key
    const { street, district, city, state } = postal.data
    applyAuto?.({ street, district, city, state }, 'CEP')
  }, [postal.data, postal.dataUpdatedAt, cep, brazil, applyAuto, clearAuto])
  if (!brazil) return null
  return <div className="md-autofill">
    {postal.isFetching && <Loading compact title="Consultando CEP…" message="" />}<p className="md-caption" role="status">{postal.isFetching ? '' : postal.error ? lookupError(postal.error) : postal.data ? `Endereço consultado via ${postal.data.provider}. Campos preenchidos permanecem editáveis; alterações manuais foram preservadas.` : cep && !validPostalCode(cep) ? 'Informe um CEP brasileiro completo de 8 dígitos para consultar.' : 'Ao completar o CEP, consultaremos o endereço. Número e complemento são manuais.'}</p>
    {postal.error && <Button variant="outline" disabled={postal.isFetching} onClick={() => { void postal.refetch() }}>Consultar CEP novamente</Button>}
    <CnpjLookup value={String(values.tax_id ?? '')} enabled={brazil} onKeyChange={() => { companyPostal.current = ''; clearAuto?.('CNPJ') }} onResolved={data => {
      const { postal_code, street, number, complement, district, city, state } = data
      companyPostal.current = postal_code
      const addressAvailable = !cep || cep === postal_code || automatic?.postal_code === 'CNPJ'
      applyAuto?.({ name: data.trade_name || data.legal_name, ...(addressAvailable ? { postal_code, street, number, complement, district, city, state } : {}), ...(data.contact_phone ? { contact_phone: data.contact_phone } : {}), ...(includeEmail && data.contact_email ? { contact_email: data.contact_email } : {}) }, 'CNPJ')
    }} />
  </div>
}
