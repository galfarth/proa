import { SortableHead } from '../../components/ui/SortableHead'
import { useState } from 'react'
import { Button } from '../../components/ui/Button'
import { Field, State } from '../quotation/ui'
import { request, useResource } from '../quotation/api'
import { ActionReviewDialog } from '../safety/ActionReviewDialog'
import { useUnsavedChangesGuard } from '../safety/useUnsavedChangesGuard'
import type { CompanyView } from '../company/CompanyPage'

type Invitation = { id: string; email: string; display_name: string; status: string; expires_at: string }
const labels: Record<string, string> = { PENDING: 'Envio em processamento', SENT: 'Enviado', FAILED: 'Falha no envio', ACCEPTED: 'Aceito', REVOKED: 'Revogado' }
export function AccountInvitations() {
  const [open, setOpen] = useState(false), [review, setReview] = useState(false), [revoke, setRevoke] = useState<Invitation>()
  const [name, setName] = useState(''), [email, setEmail] = useState(''), [company, setCompany] = useState(''), [branch, setBranch] = useState('')
  const [search, setSearch] = useState(''), [page, setPage] = useState(1), [sort, setSort] = useState(''), [notice, setNotice] = useState('')
  const invitations = useResource<{ items: Invitation[]; total: number }>(`/admin/invitations?page=${page}${sort ? `&sort=${sort}` : ''}`)
  const companies = useResource<{ items: CompanyView[] }>(open ? `/admin/companies?q=${encodeURIComponent(search)}` : null)
  const selected = useResource<CompanyView>(company ? `/companies/${company}` : null)
  const guard = useUnsavedChangesGuard({ name, email, company, branch })
  return <section className="quote-panel"><div className="quote-actions"><h2>Convites de acesso</h2><Button onClick={() => setOpen(v => !v)}>{open ? 'Ocultar formulário' : 'Novo usuário'}</Button></div>
    {notice && <p role="status">{notice}</p>}
    {open && <form onSubmit={e => { e.preventDefault(); setReview(true) }}><div className="quote-grid">
      <Field label="Nome completo" required minLength={2} maxLength={160} value={name} onChange={e => setName(e.target.value)} />
      <Field label="E-mail do convite" type="email" required maxLength={320} value={email} onChange={e => setEmail(e.target.value)} />
      <Field label="Buscar empresa" value={search} onChange={e => setSearch(e.target.value)} />
      <Field label="Empresa autorizada"><select required value={company} onChange={e => { setCompany(e.target.value); setBranch('') }}><option value="">Selecione</option>{companies.data?.items.filter(c => c.is_active).map(c => <option key={c.id} value={c.id}>{c.trade_name} • {c.company_type === 'SHIPPER' ? 'Embarcador' : 'Transportadora'}</option>)}</select></Field>
      <Field label="Filial autorizada"><select value={branch} onChange={e => setBranch(e.target.value)}><option value="">Todas as filiais da empresa</option>{selected.data?.branches.filter(b => b.is_active).map(b => <option key={b.id} value={b.id}>{b.name}</option>)}</select></Field>
    </div><p>O destinatário define sua senha no link recebido. Este fluxo não concede acesso administrativo.</p><Button type="submit" disabled={!selected.data}>Revisar convite</Button></form>}
    {invitations.loading || invitations.error ? <State loading={invitations.loading} error={invitations.error} retry={invitations.reload} /> : <div className="quote-table-wrap"><table className="quote-table"><SortableHead columns={[['name', 'Nome'], ['email', 'E-mail'], ['status', 'Situação'], ['', 'Ação']]} sort={sort} onSort={value => { setSort(value); setPage(1) }} /><tbody>{invitations.data?.items.map(row => <tr key={row.id}><td>{row.display_name}</td><td>{row.email}</td><td>{row.status === 'SENT' && new Date(row.expires_at) < new Date() ? 'Expirado' : labels[row.status]}</td><td>{!['ACCEPTED','REVOKED'].includes(row.status) && <Button variant="outline" onClick={() => setRevoke(row)}>Revogar</Button>}</td></tr>)}</tbody></table>{!invitations.data?.items.length && <p>Nenhum convite registrado.</p>}<div className="quote-actions"><Button disabled={page === 1} onClick={() => setPage(p => p - 1)}>Anteriores</Button><span>Página {page}</span><Button disabled={page * 20 >= (invitations.data?.total ?? 0)} onClick={() => setPage(p => p + 1)}>Próximos</Button></div></div>}
    {review && <ActionReviewDialog title="Enviar convite de acesso" confirmLabel="Enviar convite" onClose={() => setReview(false)} onConfirm={async () => { try { await request('/admin/invitations', { email: email.trim(), display_name: name, company_id: company, branch_id: branch || null, profile_type: selected.data?.company_type }); guard.markSaved({ name: '', email: '', company: '', branch: '' }); setName('');setEmail('');setCompany('');setBranch('');setReview(false);setOpen(false);setNotice('Convite aceito pelo serviço de e-mail. Aguarde a aceitação do destinatário.') } finally { invitations.reload() } }}><p>{name} — {email}</p><p>{selected.data?.trade_name} • {branch ? 'Filial selecionada' : 'Todas as filiais'}</p></ActionReviewDialog>}
    {revoke && <ActionReviewDialog title="Revogar convite" confirmLabel="Revogar" onClose={() => setRevoke(undefined)} onConfirm={async () => { await request(`/admin/invitations/${revoke.id}/revoke`, {});setRevoke(undefined);invitations.reload() }}><p>O convite de {revoke.email} deixará de permitir a ativação da conta.</p></ActionReviewDialog>}
  </section>
}
