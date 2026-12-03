import { SortableHead } from '../../components/ui/SortableHead'
import { useState } from 'react'
import { AccountInvitations } from './AccountInvitations'
import { AdminSummary } from './AdminSummary'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Field, Heading, State } from '../quotation/ui'
import { request, useResource } from '../quotation/api'
import { ActionReviewDialog } from '../safety/ActionReviewDialog'
import { useUnsavedChangesGuard } from '../safety/useUnsavedChangesGuard'
import { useSafety } from '../safety/context'
import type { CompanyView } from '../company/CompanyPage'
type User = { id: string; display_name: string; email: string; profile_type: string; is_active: boolean }
export function AdminUsers() {
  const [q, setQ] = useState(''), [page, setPage] = useState(1), [sort, setSort] = useState(''), [editing, setEditing] = useState<User>()
  const data = useResource<{ items: User[]; total: number }>(`/admin/users?q=${encodeURIComponent(q)}&page=${page}${sort ? `&sort=${sort}` : ''}`)
  return <section className="quote-page"><Heading title="Usuários" subtitle="Gerencie contas, convites e vínculos empresariais." />{!editing&&<AdminSummary/>}<Field label="Buscar usuário ou e-mail" type="search" value={q} onChange={e => { setQ(e.target.value); setPage(1) }} />
    {editing ? <UserEditor key={editing.id} user={editing} onClose={() => { setEditing(undefined); data.reload() }} /> : data.loading || data.error || !data.data?.items.length ? <State loading={data.loading} error={data.error} retry={data.reload}>Nenhum usuário encontrado.</State> : <div className="quote-table-wrap"><table className="quote-table"><SortableHead columns={[['name', 'Usuário'], ['email', 'E-mail'], ['profile', 'Perfil'], ['status', 'Situação'], ['', 'Ação']]} sort={sort} onSort={value => { setSort(value); setPage(1) }} /><tbody>{data.data.items.map(user => <tr key={user.id}><td>{user.display_name}</td><td>{user.email}</td><td>{user.profile_type}</td><td><Badge status={user.is_active ? 'ACTIVE' : 'CANCELLED'}>{user.is_active ? 'Ativo' : 'Inativo'}</Badge></td><td><Button variant="outline" onClick={() => setEditing(user)}>Editar usuário</Button></td></tr>)}</tbody></table><div className="quote-actions"><Button disabled={page === 1} onClick={() => setPage(p => p - 1)}>Anterior</Button><span>Página {page}</span><Button disabled={page * 20 >= data.data.total} onClick={() => setPage(p => p + 1)}>Próxima</Button></div></div>}
    {!editing && <AccountInvitations />}
  </section>
}
function UserEditor({ user, onClose }: { user: User; onClose: () => void }) {
  const [name,setName] = useState(user.display_name), [active,setActive] = useState(user.is_active), [review,setReview] = useState(false)
  const [company,setCompany] = useState(''), [branch,setBranch] = useState(''), [memberActive,setMemberActive] = useState(true), [memberReview,setMemberReview] = useState(false)
  const companies=useResource<{ items: CompanyView[] }>('/admin/companies')
  const selected=useResource<CompanyView>(company ? `/companies/${company}` : null)
  const members=useResource<{ id: string; company_id: string; branch_id: string | null; is_active: boolean }[]>(`/admin/users/${user.id}/memberships`)
  const guard=useUnsavedChangesGuard({ name,active })
  const memberGuard=useUnsavedChangesGuard({ company,branch,memberActive })
  const safety=useSafety()
  return <><form className="quote-panel" onSubmit={e => { e.preventDefault();setReview(true) }}><h2>Editar usuário</h2><div className="quote-grid"><Field label="Nome completo" required minLength={2} maxLength={160} value={name} onChange={e => setName(e.target.value)} /><Field label="E-mail" disabled value={user.email} /><Field label="Perfil" disabled value={user.profile_type} /></div><label><input type="checkbox" checked={active} onChange={e => setActive(e.target.checked)} /> Conta ativa</label><div className="quote-actions"><Button variant="outline" onClick={() => safety.requestLeave(onClose)}>Voltar</Button><Button type="submit">Revisar alterações</Button></div></form>
    {user.profile_type !== 'ADMIN' && <section className="quote-panel"><h2>Vínculos empresariais</h2>{members.data?.map(m => <p key={m.id}>{companies.data?.items.find(c => c.id === m.company_id)?.trade_name ?? m.company_id} • {m.branch_id ? 'Filial específica' : 'Todas as filiais'} • {m.is_active ? 'Ativo' : 'Inativo'}</p>)}<div className="quote-grid"><Field label="Empresa do vínculo"><select value={company} onChange={e => { setCompany(e.target.value);setBranch('') }}><option value="">Selecione</option>{companies.data?.items.filter(c => c.company_type === user.profile_type).map(c => <option key={c.id} value={c.id}>{c.trade_name}</option>)}</select></Field><Field label="Filial do vínculo"><select value={branch} onChange={e => setBranch(e.target.value)}><option value="">Todas as filiais da empresa</option>{selected.data?.branches.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}</select></Field></div><label><input type="checkbox" checked={memberActive} onChange={e => setMemberActive(e.target.checked)} /> Vínculo ativo</label><Button disabled={!company} onClick={() => setMemberReview(true)}>Revisar vínculo</Button></section>}
    {review && <ActionReviewDialog title="Atualizar usuário" confirmLabel="Salvar alterações" onClose={() => setReview(false)} onConfirm={async () => { await request(`/admin/users/${user.id}`, { display_name:name,is_active:active }, 'PUT');guard.markSaved();setReview(false) }}><p>{name} • {active ? 'Conta ativa' : 'Bloquear acesso à aplicação'}. O perfil de acesso não será alterado.</p></ActionReviewDialog>}
    {memberReview && <ActionReviewDialog title="Alterar vínculo empresarial" confirmLabel="Confirmar vínculo" onClose={() => setMemberReview(false)} onConfirm={async () => { await request(`/admin/users/${user.id}/memberships`, { company_id:company,branch_id:branch || null,is_active:memberActive });memberGuard.markSaved();setMemberReview(false);members.reload() }}><p>{memberActive ? 'Conceder' : 'Revogar'} acesso de {user.display_name} à empresa selecionada{branch ? ', somente nesta filial' : ', em todas as filiais'}.</p></ActionReviewDialog>}
  </>
}
