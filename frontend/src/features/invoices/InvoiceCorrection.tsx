import { useState } from 'react'
import { useUnsavedChangesGuard } from '../safety/useUnsavedChangesGuard'
import { Button } from '../../components/ui/Button'
import { ActionReviewDialog } from '../safety/ActionReviewDialog'
import { request, useResource } from '../quotation/api'
import { Field, State } from '../quotation/ui'
import { dateLabel, money } from '../quotation/format'
type Correction = { id: string; reason: string; created_at: string; resubmitted_at: string | null; snapshot: { total_value: string; cte_count: number } }
export function InvoiceCorrection({ id, status, carrier, reload }: { id:string; status:string; carrier:boolean; reload:()=>void }) {
  const history=useResource<Correction[]>(`/invoices/${id}/corrections`)
  const [review,setReview]=useState(false),[reason,setReason]=useState('')
  const guard=useUnsavedChangesGuard(reason)
  return <section className="quote-panel"><h2>Histórico de correções</h2>{!carrier&&status==='DIVERGENT'&&<Button variant="outline" onClick={()=>setReview(true)}>Devolver para correção</Button>}{history.loading||history.error?<State loading={history.loading} error={history.error} retry={history.reload}/>:history.data?.length?history.data.map(row=><div key={row.id}><h3>Devolvida em {dateLabel(row.created_at)}</h3><p>{row.reason}</p><p>Composição anterior: {row.snapshot.cte_count} CT-e(s) • {money(row.snapshot.total_value)}</p><p>{row.resubmitted_at?`Reenviada em ${dateLabel(row.resubmitted_at)}`:'Aguardando correção e reenvio pela transportadora.'}</p></div>):<p className="quote-caption">Nenhuma devolução registrada.</p>}
    {review&&<ActionReviewDialog title="Devolver fatura para correção" confirmLabel="Confirmar devolução" confirmDisabled={reason.trim().length<3} onClose={()=>guard.requestLeave(()=>{guard.markSaved('');setReason('');setReview(false)})} onConfirm={async()=>{await request(`/invoices/${id}/return-for-correction`,{reason});guard.markSaved('');setReview(false);setReason('');history.reload();reload()}}><p>A transportadora poderá corrigir a composição e reenviar. A cobrança anterior e as auditorias ficam no histórico. CT-es e contrato não serão alterados.</p><Field label="Motivo da devolução" required minLength={3} maxLength={4000} value={reason} onChange={e=>setReason(e.target.value)}/></ActionReviewDialog>}
  </section>
}
