import { useUnsavedChangesGuard } from '../safety/useUnsavedChangesGuard'
import { useState } from 'react'
import { Button } from '../../components/ui/Button'
import { ConfirmDialog } from '../master-data/ConfirmDialog'
import { errorMessage, request } from './api'
import { dateLabel, money, quantity } from './format'
import type { ComparisonProposal } from './types'
import { Field } from './ui'
import '../master-data/master-data.css'

export function ProposalTerms({ proposal: p }: { proposal: ComparisonProposal }) {
  return <dl className="quote-facts">{[['Transportadora', p.carrier_name], ['Valor total', money(p.freight_value)], ['Preço/t', `${money(p.price_per_ton)}/t`], ['Capacidade', `${quantity(p.available_capacity)} ${p.demand.unit}`], ['Veículo', p.vehicle_type || 'Não informado'], ['Disponibilidade', dateLabel(p.loading_availability)], ['Validade', dateLabel(p.validity_date)]].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
}

export function SelectionDialog({ proposal, bidId, onClose, onSaved }: { proposal?: ComparisonProposal; bidId: string; onClose: () => void; onSaved: () => void }) {
  const [reason, setReason] = useState('')
  const guard = useUnsavedChangesGuard(reason)
  const close = () => guard.requestLeave(onClose)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const reversing = !proposal
  async function save(event: React.FormEvent) {
    event.preventDefault()
    if (busy || !reason.trim()) return
    setBusy(true); setError('')
    try {
      await request(reversing ? `/bids/${bidId}/selection/reverse` : `/proposals/${proposal.id}/select`, reversing ? { reason: reason.trim() } : { bid_id: bidId, justification: reason.trim() })
      guard.markSaved(); onSaved(); onClose()
    } catch (cause) { setError(errorMessage(cause)); setBusy(false) }
  }
  return <ConfirmDialog busy={busy} onClose={close}><form className="quote-decision-dialog" onSubmit={save}><h2>{reversing ? 'Reverter seleção' : 'Confirmar seleção'}</h2>{proposal && <ProposalTerms proposal={proposal} />}<p className="quote-caption">{reversing ? 'O Bid voltará para análise. A decisão anterior e seu motivo permanecerão no histórico.' : 'Esta decisão encerra o recebimento e seleciona uma única proposta. A contratação será preparada na próxima fase.'}</p><Field label={reversing ? 'Motivo da reversão' : 'Justificativa da decisão'}><textarea required maxLength={4000} value={reason} onChange={e => setReason(e.target.value)} disabled={busy} /></Field>{error && <p className="quote-error" role="alert">{error}</p>}<div className="quote-actions"><Button variant="outline" disabled={busy} onClick={close}>Cancelar</Button><Button className={reversing ? "safety-destructive" : undefined} type="submit" disabled={busy || !reason.trim()}>{busy ? 'Salvando…' : reversing ? 'Confirmar reversão' : 'Confirmar seleção'}</Button></div></form></ConfirmDialog>
}
