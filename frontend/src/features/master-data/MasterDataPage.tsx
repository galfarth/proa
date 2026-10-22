import { Loading } from '../../components/feedback/Loading'
import { PageHeader } from '../../components/layout/PageHeader'
import { ResourceState } from '../../components/feedback/ResourceState'
import { MaterialField } from '../../components/forms/MaterialField'
import { useState } from 'react'
import { NavLink, useOutletContext } from 'react-router'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Button } from '../../components/ui/Button'
import { useAuth } from '../auth/hooks/useAuth'
import { useOrganization } from '../organization/useOrganization'
import { listCatalog, saveCatalog, catalogError } from './api'
import { catalogLabels, isGlobalResource, type MasterDataResource, type MasterDataRecord } from './types'
import { FormDrawer } from './FormDrawer'
import { useDebouncedValue } from './useDebouncedValue'
import './master-data.css'
import { ConfirmDialog } from './ConfirmDialog'
import type { AppLayoutContext } from '../../layouts/app/AppLayout'
export function MasterDataPage({ resource }: { resource: MasterDataResource }) {
  const org = useOrganization()
  const { profile } = useAuth()
  const { query } = useOutletContext<AppLayoutContext>()
  const admin = profile?.profile_type === 'ADMIN'
  const canManage = isGlobalResource(resource) ? admin : profile?.profile_type === 'SHIPPER' && !!org.activeCompany
  return <CatalogPage key={`${resource}:${org.scopeKey}:${admin ? query : ''}`} resource={resource} companyId={org.activeCompany?.id} companyName={org.activeCompany?.name} userId={profile?.id} loadingOrganization={org.loading} admin={admin} canManage={canManage} globalSearch={admin ? query : ''} />
}
function CatalogPage({ resource, companyId, companyName, userId, loadingOrganization, admin, canManage, globalSearch }: { resource: MasterDataResource; companyId?: string; companyName?: string; userId?: string; loadingOrganization: boolean; admin: boolean; canManage: boolean; globalSearch: string }) {
  const cache = useQueryClient()
  const [search, setSearch] = useState('')
  const [active, setActive] = useState('true')
  const [page, setPage] = useState(1)
  const [editing, setEditing] = useState<MasterDataRecord | 'new' | null>(null)
  const [confirm, setConfirm] = useState<MasterDataRecord | null>(null)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const q = useDebouncedValue(search || globalSearch, 300)
  const global = isGlobalResource(resource)
  const query = useQuery({ queryKey: ['catalog', userId, companyId, resource, 'list', q, active, page], enabled: global || !!companyId,
    queryFn: ({ signal }) => listCatalog(resource, { company_id: global ? undefined : companyId, q, active: active === '' ? undefined : active, page, page_size: 20 }, signal) })
  function refresh() { void cache.invalidateQueries({ queryKey: ['catalog', userId, companyId, resource] }) }
  async function changeActive() { if (!confirm || busy) return; setBusy(true); setError(''); try { await saveCatalog(resource, { is_active: !confirm.is_active }, confirm.id); setMessage(confirm.is_active ? 'Cadastro inativado. O histórico foi preservado.' : 'Cadastro ativado.'); setConfirm(null); refresh() } catch (e) { setError(catalogError(e)) } finally { setBusy(false) } }
  return <section className="md-page">
    {admin && <nav className="md-resource-nav" aria-label="Catálogos globais"><NavLink to="/admin" end>Unidades</NavLink><NavLink to="/admin/vehicle-types">Tipos de veículo</NavLink><NavLink to="/admin/vehicle-implements">Implementos</NavLink></nav>}
    <PageHeader title={catalogLabels[resource].title} subtitle={admin ? resource === 'units' ? 'Mantenha as unidades de medida disponíveis no PROA.' : 'Mantenha os tipos de veículo disponíveis no PROA.' : catalogLabels[resource].description}>{canManage && <Button onClick={() => setEditing('new')}>Cadastrar {catalogLabels[resource].singular}</Button>}</PageHeader>
    <p className="md-caption">{global ? 'Catálogo global • manutenção pela Administração' : companyName ?? 'Selecione uma empresa na barra superior.'}</p>
    {loadingOrganization && <Loading compact title="Carregando contexto…" message="" />}
    {(global || companyId) && <div className="md-card"><div className="md-toolbar"><MaterialField  label={<>Buscar cadastro</>}><input type="search" value={search} placeholder={globalSearch || 'Código ou nome'} onChange={e => { setSearch(e.target.value); setPage(1) }} /></MaterialField><MaterialField  label={<>Situação</>}><select aria-label="Situação" value={active} onChange={e => { setActive(e.target.value); setPage(1) }}><option value="true">Ativos</option><option value="false">Inativos</option><option value="">Todos</option></select></MaterialField></div>
      {query.isPending ? <ResourceState loading /> : query.error ? <p role="alert" className="md-state">{catalogError(query.error)} <button type="button" onClick={() => { void query.refetch() }}>Tentar novamente</button></p> : !query.data?.items.length ? <p className="md-state" role="status">{q ? 'Nenhum resultado para a busca.' : 'Nenhum cadastro encontrado.'}</p> : <div className="md-table-scroll"><table className="md-table"><thead><tr><th>Código</th><th>Nome</th><th>Situação</th>{canManage && <th>Ações</th>}</tr></thead><tbody>{query.data.items.map(record => <tr key={record.id}><td>{record.code}</td><td><strong>{record.name}</strong>{record.city && <small>{record.city} / {record.state}</small>}{record.symbol && <small>{record.symbol}</small>}</td><td><span className={`md-badge${record.is_active ? ' md-badge--active' : ''}`}>{record.is_active ? 'Ativo' : 'Inativo'}</span></td>{canManage && <td><div className="md-table-actions"><button type="button" aria-label={`Editar ${record.name}`} onClick={() => setEditing(record)}>Editar</button><button type="button" onClick={() => { setError(''); setConfirm(record) }}>{record.is_active ? 'Inativar' : 'Ativar'}</button></div></td>}</tr>)}</tbody></table></div>}
      <div className="md-pagination"><span>{query.data?.total ?? 0} registro(s)</span><button type="button" disabled={page === 1} onClick={() => setPage(p => p - 1)}>Anterior</button><span>Página {page}</span><button type="button" disabled={page * 20 >= (query.data?.total ?? 0)} onClick={() => setPage(p => p + 1)}>Próxima</button></div>
    </div>}
    {message && <p role="status" className="md-success">{message}</p>}
    {editing && canManage && <FormDrawer key={editing === 'new' ? 'new' : editing.id} resource={resource} companyId={companyId} record={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} onSaved={saved => { setEditing(null); setMessage(`Cadastro salvo. Código atribuído: ${saved.code}.`); refresh() }} />}
    {confirm && <ConfirmDialog admin={admin} busy={busy} onClose={() => setConfirm(null)}><div><h2>{confirm.is_active ? 'Inativar' : 'Ativar'} {confirm.name}?</h2><p>{confirm.is_active ? 'As operações anteriores manterão a referência a este cadastro.' : 'O cadastro ficará disponível para novas operações.'}</p>{error && <p role="alert">{error}</p>}<Button variant="outline" disabled={busy} onClick={() => setConfirm(null)}>Cancelar</Button><Button className={confirm.is_active ? "safety-destructive" : undefined} disabled={busy} onClick={() => { void changeActive() }}>Confirmar</Button></div></ConfirmDialog>}
  </section>
}
