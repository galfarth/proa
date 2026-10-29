import { useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { Button } from '../../components/ui/Button'
import { ApiError } from '../../services/api'
import { useOrganization } from '../organization/useOrganization'
import { errorMessage, request, useResource } from '../quotation/api'
import { Back, Field, Heading, State } from '../quotation/ui'
import { dateLabel, money } from '../quotation/format'
import type { Page } from '../quotation/types'
import type { Cte } from '../ctes/types'
import type { Invoice } from './types'
import { useUnsavedChangesGuard } from '../safety/useUnsavedChangesGuard'
import '../quotation/quotation.css'
export function InvoiceForm() {
  const { id } = useParams()
  const resource = useResource<Invoice>(id ? `/invoices/${id}` : null)
  const org = useOrganization()
  if (resource.loading || resource.error) return <State loading={resource.loading} error={resource.error} retry={resource.reload} />
  if (!org.activeCompany || !org.activeBranch) return <State>Selecione empresa e filial.</State>
  if (resource.data && resource.data.status !== 'DRAFT') return <State>A cobrança enviada não permite alterar a composição.</State>
  return <Form key={`${org.scopeKey}:${id ?? 'new'}`} existing={resource.data} />
}
function Form({ existing }: { existing?: Invoice }) {
  const org = useOrganization(); const navigate = useNavigate()
  const [selected, setSelected] = useState<Cte[]>(existing?.ctes ?? [])
  const [due, setDue] = useState(existing?.due_date ?? '')
  const [notes, setNotes] = useState(existing?.notes ?? '')
  const [q, setQ] = useState(''); const [page, setPage] = useState(1)
  const [busy, setBusy] = useState(false); const [error, setError] = useState('')
  const [requestId] = useState(() => crypto.randomUUID())
  const lock = useRef(false)
  const guard = useUnsavedChangesGuard({ selected: selected.map(c => c.id), due, notes })
  const params = new URLSearchParams({ unbilled: 'true', page_size: '20', page: String(page), q, company_id: org.activeCompany!.id, branch_id: org.activeBranch!.id })
  const docs = useResource<Page<Cte>>(`/ctes?${params}`)
  const visible = [...(docs.data?.items ?? []), ...(existing?.ctes ?? []).filter(c => !docs.data?.items.some(d => d.id === c.id))]
  // Presentation only. The API independently recomputes and persists the authoritative total.
  const cents = selected.reduce((sum, c) => sum + Math.round(Number(c.freight_value) * 100), 0)
  async function save(review = false) {
    if (lock.current) return
    lock.current = true; setBusy(true); setError('')
    try {
      const row = await request<Invoice>(existing ? `/invoices/${existing.id}` : '/invoices', { request_id: requestId, due_date: due, notes, cte_ids: selected.map(c => c.id) }, existing ? 'PATCH' : 'POST')
      guard.markSaved()
      navigate(`/carrier/invoices/${row.id}`, { state: { review, success: 'Rascunho salvo. Revise os dados antes de enviar a cobrança.' } })
    } catch (cause) { setError(cause instanceof ApiError && cause.detail ? cause.detail : errorMessage(cause)) } finally { lock.current = false; setBusy(false) }
  }
  return <section className="quote-page"><Heading title={existing ? 'Editar cobrança' : 'Nova cobrança'} subtitle="Selecione CT-es do mesmo Embarcador. O total será calculado pelo PROA."><Back to="/carrier/invoices" /></Heading><form onSubmit={e => { e.preventDefault(); void save((e.nativeEvent as SubmitEvent).submitter?.getAttribute("value") === "review") }} className="quote-split"><section className="quote-panel quote-form"><Field label="Buscar CT-e disponível" value={q} onChange={e => { setQ(e.target.value); setPage(1) }} />{docs.loading || docs.error ? <State loading={docs.loading} error={docs.error} retry={docs.reload} /> : !visible.length ? <State>Nenhum CT-e elegível encontrado.</State> : visible.map(c => <label className="quote-check" key={c.id}><input type="checkbox" disabled={busy} checked={selected.some(d => d.id === c.id)} onChange={e => setSelected(rows => e.target.checked ? [...rows, c] : rows.filter(d => d.id !== c.id))} /><span><strong>CT-e {c.number} • {money(c.freight_value)}</strong><small>{c.company_name} • {c.contract_number} • {c.origin} → {c.destination} • {dateLabel(c.issue_date)}</small></span></label>)}<div className="quote-actions"><Button variant="outline" disabled={page === 1} onClick={() => setPage(p => p - 1)}>Anterior</Button><Button variant="outline" disabled={!docs.data || page * 20 >= docs.data.total} onClick={() => setPage(p => p + 1)}>Próxima</Button></div></section><aside className="quote-panel quote-summary" style={{ position: 'sticky', top: 16, alignSelf: 'start' }}><h2>Resumo da cobrança</h2><dl className="quote-facts"><div><dt>CT-es selecionados</dt><dd>{selected.length}</dd></div><div><dt>Valor total</dt><dd>{money(String(cents / 100))}</dd></div></dl><Field label="Vencimento" type="date" required value={due} onChange={e => setDue(e.target.value)} /><Field label="Observações (opcional)"><textarea value={notes} maxLength={4000} onChange={e => setNotes(e.target.value)} /></Field>{error && <p role="alert" className="quote-error">{error}</p>}<p className="quote-caption">O número será gerado automaticamente ao salvar. O envio acontece após a revisão.</p><Button type="submit" disabled={busy || !selected.length}>{busy ? 'Salvando…' : 'Salvar rascunho'}</Button><Button type="submit" value="review" disabled={busy || !selected.length}>Revisar e enviar</Button></aside></form></section>
}
