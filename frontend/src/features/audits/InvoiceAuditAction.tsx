import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { Button } from '../../components/ui/Button'
import { request, useResource } from '../quotation/api'
import { money } from '../quotation/format'
import { State } from '../quotation/ui'
import { ActionReviewDialog } from '../safety/ActionReviewDialog'
import type { Audit } from './types'

export function InvoiceAuditAction({ invoiceId, invoiceNumber, total, status }: { invoiceId: string; invoiceNumber: string; total: string; status: string }) {
  const history = useResource<Audit[]>(`/invoices/${invoiceId}/audits`)
  const [review, setReview] = useState(false)
  const [requestId, setRequestId] = useState(() => crypto.randomUUID())
  const navigate = useNavigate()
  async function run() {
    const row = await request<Audit>(`/invoices/${invoiceId}/audits`, { request_id: requestId })
    setReview(false)
    setRequestId(crypto.randomUUID())
    navigate(`/app/audits/${row.id}`)
  }
  return <>
    {history.error ? <State error={history.error} retry={history.reload} /> : history.data?.map((audit, index) => <Link key={audit.id} className="quote-link" to={`/app/audits/${audit.id}`}>{index === 0 ? 'Abrir auditoria' : 'Análise anterior'} — {audit.code}</Link>)}
    {['SUBMITTED', 'UNDER_AUDIT', 'DIVERGENT'].includes(status) && <Button onClick={() => setReview(true)}>{history.data?.length ? 'Executar nova análise' : 'Iniciar auditoria'}</Button>}
    {review && <ActionReviewDialog title="Iniciar auditoria?" confirmLabel="Executar análise" onClose={() => setReview(false)} onConfirm={run}>
      <p>{invoiceNumber} • {money(total)}</p><p>O PROA irá comparar os CT-es, os contratos e a seleção aceita. O resultado será registrado com seu usuário como responsável. Análises anteriores serão preservadas.</p>
    </ActionReviewDialog>}
  </>
}
