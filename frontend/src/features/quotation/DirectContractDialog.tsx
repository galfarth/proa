import { useState } from 'react'
import { useNavigate } from 'react-router'
import { Button } from '../../components/ui/Button'
import { ConfirmDialog } from '../master-data/ConfirmDialog'
import { useUnsavedChangesGuard } from '../safety/useUnsavedChangesGuard'
import { errorMessage, request, useResource } from './api'
import { money, quantity } from './format'
import type { Bid, Demand } from './types'
import { Field, State } from './ui'
import '../master-data/master-data.css'

type CarrierOption = { company_id: string; company_name: string; branch_id: string; branch_name: string; city: string; state: string }

export function DirectContractDialog({ bid, demand, onClose }: { bid: Bid; demand: Demand; onClose: () => void }) {
  const navigate = useNavigate()
  const resource = useResource<CarrierOption[]>(`/bids/${bid.id}/direct-contract-options`)
  const [requestId] = useState(() => crypto.randomUUID())
  const [branch, setBranch] = useState('')
  const [amount, setAmount] = useState('')
  const [draft, setDraft] = useState<Record<string, string>>({})
  const guard = useUnsavedChangesGuard(draft)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const options = resource.data ?? []
  const selected = options.find(o => o.branch_id === (branch || (options.length === 1 ? options[0].branch_id : '')))
  const perTon = bid.pricing_basis === 'PER_TON'
  const total = perTon ? Number(amount) * Number(demand.volume) : Number(amount)
  const close = () => guard.requestLeave(onClose)
  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || !selected) return
    const values = Object.fromEntries(new FormData(event.currentTarget))
    setBusy(true); setError('')
    try {
      const contract = await request<{ id: string }>(`/bids/${bid.id}/direct-contract`, {
        ...values, request_id: requestId, carrier_company_id: selected.company_id,
        carrier_branch_id: selected.branch_id,
      })
      guard.markSaved(); navigate(`/app/contracts/${contract.id}`, { state: { success: 'Contrato gerado por contratação direta. Confira as condições e ative o contrato.' } })
    } catch (cause) { setError(errorMessage(cause)); setBusy(false) }
  }
  return <ConfirmDialog role="dialog" label="Contratar diretamente no Bid" busy={busy} onClose={close}><form className="quote-decision-dialog" onSubmit={save} onChange={event => setDraft(Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>)}>
    <h2>Contratar diretamente no Bid</h2>
    <p className="quote-caption">Informe as condições acordadas. O contrato será gerado em rascunho e o recebimento de propostas será encerrado. Não é necessário importar XML para contratar.</p>
    <dl className="quote-facts"><div><dt>Rota</dt><dd>{demand.origin} → {demand.destination}</dd></div><div><dt>Volume da demanda</dt><dd>{quantity(demand.volume)} {demand.unit}</dd></div></dl>
    {resource.loading || resource.error ? <State loading={resource.loading} error={resource.error} retry={resource.reload} /> : !options.length ? <p role="status" className="quote-info">Nenhuma filial ativa das transportadoras convidadas está disponível. Confira o cadastro e os convites do Bid.</p> : <fieldset disabled={busy} className="quote-direct-fields">
      <Field label="Transportadora / filial"><select required value={selected?.branch_id ?? ''} onChange={event => setBranch(event.target.value)}><option value="">Selecione a transportadora</option>{options.map(option => <option key={option.branch_id} value={option.branch_id}>{option.company_name} • {option.branch_name} • {option.city}/{option.state}</option>)}</select></Field>
      <Field label={perTon ? 'Valor por tonelada (R$/t)' : bid.pricing_basis === 'PER_TRIP' ? 'Valor por viagem (R$)' : 'Valor total (R$)'} name="amount" type="number" min="0.01" max="999999999999.99" step="0.01" required value={amount} onChange={event => setAmount(event.target.value)} />
      {Number(amount) > 0 && <p role="status" className="quote-caption">{bid.pricing_basis === 'PER_TRIP' ? 'Valor por viagem' : 'Valor contratado'}: {money(String(total))}{perTon ? ` • ${quantity(demand.volume)} t × ${money(amount)}/t` : ''}</p>}
      <div className="quote-direct-dates"><Field label="Vigência — início" name="valid_from" type="date" required defaultValue={demand.loading_date} /><Field label="Vigência — fim" name="valid_until" type="date" required defaultValue={demand.loading_end_date} /></div>
      <Field label="Condições de pagamento" name="payment_terms" required maxLength={240} defaultValue={demand.payment_terms} />
      <Field label="Reajuste" name="adjustment" maxLength={240} defaultValue={demand.adjustment} />
      <Field label="Justificativa da contratação direta"><textarea name="justification" required maxLength={4000} /></Field>
      <Field label="Observações" name="notes" maxLength={4000} />
    </fieldset>}
    <p className="quote-caption">As condições serão registradas pelo embarcador. Esse registro não representa uma proposta enviada ou um aceite eletrônico pela transportadora.</p>
    {error && <p className="quote-error" role="alert">{error}</p>}
    <div className="quote-actions"><Button disabled={busy} variant="outline" onClick={close}>Voltar</Button><Button type="submit" disabled={busy || !selected}>{busy ? 'Gerando contrato…' : 'Gerar contrato em rascunho'}</Button></div>
  </form></ConfirmDialog>
}

export function DirectContractAction({ bid, demand }: { bid: Bid; demand: Demand }) {
  const [open, setOpen] = useState(false)
  if (!['OPEN', 'UNDER_REVIEW'].includes(bid.status)) return null
  return <><Button onClick={() => setOpen(true)}>Contratar diretamente</Button>{open && <DirectContractDialog bid={bid} demand={demand} onClose={() => setOpen(false)} />}</>
}
