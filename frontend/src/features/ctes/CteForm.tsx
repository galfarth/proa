import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { Button } from '../../components/ui/Button'
import { errorMessage, request, useResource } from '../quotation/api'
import { Back, Field, Heading, State } from '../quotation/ui'
import type { Page } from '../quotation/types'
import type { Contract } from '../contracts/types'
import type { Cte } from './types'
import { quantity } from '../quotation/format'
import '../quotation/quotation.css'
export function CteForm() {
  const [params] = useSearchParams()
  const [contractId, setContractId] = useState(params.get('contract_id') || '')
  const [search, setSearch] = useState('')
  const contracts = useResource<Page<Contract>>(`/contracts?status=ACTIVE&q=${encodeURIComponent(search)}`)
  const selected = useResource<Contract>(contractId ? `/contracts/${contractId}` : null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const navigate = useNavigate()
  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); if (busy) return; setBusy(true); setError('')
    const values = Object.fromEntries(new FormData(e.currentTarget))
    try { const row = await request<Cte>('/ctes', { ...values, contract_id: contractId, access_key: values.access_key || null }); navigate(`/app/ctes/${row.id}`) } catch (e) { setError(errorMessage(e)) } finally { setBusy(false) }
  }
  return <section className="quote-page"><Heading title="Cadastrar CT-e" subtitle="Registro manual vinculado às condições do contrato."><Back to="/app/ctes" /></Heading><form className="quote-panel cte-form" onSubmit={save}><Field label="Buscar contrato" value={search} onChange={e => setSearch(e.target.value)} /><Field label="Contrato"><select aria-label="Contrato" required value={contractId} onChange={e => setContractId(e.target.value)}><option value="">Selecione um contrato ativo</option>{selected.data && !contracts.data?.items.some(c => c.id === selected.data?.id) && <option value={selected.data.id}>{selected.data.contract_number}</option>}{contracts.data?.items.map(c => <option key={c.id} value={c.id}>{c.contract_number} — {c.carrier_name}</option>)}</select></Field>{contracts.loading && <State loading />}{contracts.error && <State error={contracts.error} retry={contracts.reload} />}{selected.data && <p className="quote-caption">{selected.data.origin} → {selected.data.destination} • Saldo: {quantity(selected.data.remaining_volume)} {selected.data.unit}</p>}<div className="quote-grid"><Field label="Número" name="number" required maxLength={40} /><Field label="Série" name="series" maxLength={10} /><Field label="Data de emissão" name="issue_date" type="date" required /><Field label="Volume transportado" name="volume" type="number" min="0.001" step="0.001" required /><Field label="Valor do frete (R$)" name="freight_value" type="number" min="0.01" step="0.01" required /><Field label="Chave de acesso (opcional)" name="access_key" inputMode="numeric" pattern="[0-9]{44}" maxLength={44} /></div><p className="quote-caption">Empresa, transportadora, origem e destino são preenchidos pelo contrato. A conferência financeira será realizada na auditoria; este cadastro não consulta a SEFAZ.</p>{error && <p role="alert" className="quote-error">{error}</p>}<Button type="submit" disabled={busy || !contractId}>{busy ? 'Salvando…' : 'Salvar CT-e'}</Button></form></section>
}
