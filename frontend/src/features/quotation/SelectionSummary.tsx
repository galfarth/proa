import { Link, useNavigate } from 'react-router'
import { useState } from 'react'
import { Button } from '../../components/ui/Button'
import { useResource, request, errorMessage } from './api'
import { dateLabel, money } from './format'
import { SelectionDialog } from './SelectionDialog'
import type { SelectionHistory } from './types'
import { Badge, State } from './ui'
export function SelectionSummary({ bidId, onChanged }: { bidId: string; onChanged: () => void }) {
  const navigate = useNavigate()
  const [preparing, setPreparing] = useState(false)
  const [error, setError] = useState('')
  const resource = useResource<SelectionHistory>(`/bids/${bidId}/selection`)
  const [reversing, setReversing] = useState(false)
  if (resource.loading || resource.error) return <State loading={resource.loading} error={resource.error} retry={resource.reload} />
  if (resource.data?.direct_contract) {
    const contract = resource.data.direct_contract
    return <section className="quote-panel quote-selection-summary"><h2>Contratação direta registrada</h2><p>{contract.carrier_name} • {money(contract.freight_value)}</p><p className="quote-caption">Condições registradas pelo embarcador, sem proposta enviada pela transportadora.</p><Link className="button button--primary" to={`/app/contracts/${contract.id}`}>Consultar contrato {contract.contract_number}</Link></section>
  }
  if (!resource.data || !resource.data.history.length) return null
  const { active, history, can_reverse } = resource.data
  return <section className="quote-panel quote-selection-summary"><h2>Decisão do Bid</h2>{active ? <><Badge status="AWARDED" /><dl className="quote-facts"><div><dt>Transportadora selecionada</dt><dd>{active.decision_snapshot.carrier_name}</dd></div><div><dt>Valor aceito</dt><dd>{money(active.decision_snapshot.freight_value)}</dd></div><div><dt>Data da decisão</dt><dd>{new Date(active.selected_at).toLocaleString('pt-BR')}</dd></div></dl><div className="quote-actions"><Button disabled={preparing} onClick={async () => { setPreparing(true); setError(''); try { const contract = await request<{ id: string }>(`/selections/${active.id}/contract`, {}); navigate(`/app/contracts/${contract.id}`) } catch (e) { setError(errorMessage(e)); setPreparing(false) } }}>Preparar contratação</Button>{can_reverse && <Button variant="outline" onClick={() => setReversing(true)}>Reverter seleção</Button>}</div></> : <p className="quote-caption">Seleção revertida. O Bid voltou para análise.</p>}{error && <p className="quote-error" role="alert">{error}</p>}<details className="quote-extra"><summary>Histórico de decisões ({history.length})</summary><ul className="quote-timeline">{history.map(h => <li key={h.id}>{h.decision_snapshot.carrier_name} • {money(h.decision_snapshot.freight_value)}<small>{new Date(h.selected_at).toLocaleString('pt-BR')}</small><p>{h.justification}</p>{h.reversed_at && <p>Revertida em {dateLabel(h.reversed_at)}: {h.reversal_reason}</p>}</li>)}</ul></details>{reversing && <SelectionDialog bidId={bidId} onClose={() => setReversing(false)} onSaved={() => { resource.reload(); onChanged() }} />}</section>
}
