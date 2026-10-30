import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { PageHeader } from '../../components/layout/PageHeader'
import { ResourceState } from '../../components/feedback/ResourceState'
import { Button } from '../../components/ui/Button'
import { apiRequest } from '../../services/api'
import { useOrganization } from '../organization/useOrganization'
import { OperationalRegistryForm, type OperationalKind, type OperationalRecord } from './OperationalRegistryForm'
import './master-data.css'

type Partner = OperationalRecord & { id: string; code: string; name: string; tax_id: string | null; roles: string[]; identity_status: 'PENDING' | 'CONFIRMED'; is_active: boolean }
type Address = OperationalRecord & { id: string; location_name: string; city: string; state: string; ibge_code: string | null; is_incomplete: boolean }
type Recipient = OperationalRecord & { id: string; name: string; classification: string }
type Warehouse = OperationalRecord & { id: string; code: string; name: string; operational_identifier: string; city: string; state: string; scheduling_rules: string; supplier_ids: string[]; is_active: boolean }
type Editing = { kind: OperationalKind; record?: OperationalRecord; partnerId?: string } | null

async function get<T>(path: string, signal?: AbortSignal): Promise<T> { const response = await apiRequest(path, { signal }); return response.json() as Promise<T> }

export function OperationalRegistryPage({ kind }: { kind: 'partners' | 'warehouses' }) {
  const companyId = useOrganization().activeCompany?.id
  return <OperationalRegistryContent key={`${companyId ?? ''}:${kind}`} kind={kind} companyId={companyId} />
}

function OperationalRegistryContent({ kind, companyId }: { kind: 'partners' | 'warehouses'; companyId?: string }) {
  const cache = useQueryClient()
  const [selected, setSelected] = useState<Partner | null>(null)
  const [editing, setEditing] = useState<Editing>(null)
  const [search, setSearch] = useState('')
  const [active, setActive] = useState('true')
  const [page, setPage] = useState(1)
  const pageSize = 20
  const resource = useQuery({ queryKey: ['operational-registry', companyId, kind], enabled: !!companyId, queryFn: ({ signal }) => get<Partner[] | Warehouse[]>(`/operational/${kind}?company_id=${companyId}`, signal) })
  const allPartners = useQuery({ queryKey: ['operational-registry', companyId, 'partners'], enabled: !!companyId, queryFn: ({ signal }) => get<Partner[]>(`/operational/partners?company_id=${companyId}`, signal) })
  const addresses = useQuery({ queryKey: ['partner-addresses', companyId, selected?.id], enabled: !!companyId && !!selected, queryFn: ({ signal }) => get<Address[]>(`/operational/addresses?company_id=${companyId}&partner_id=${selected?.id}`, signal) })
  const recipients = useQuery({ queryKey: ['partner-recipients', companyId, selected?.id], enabled: !!companyId && !!selected, queryFn: ({ signal }) => get<Recipient[]>(`/operational/recipients?company_id=${companyId}&partner_id=${selected?.id}`, signal) })
  const rows = useMemo(() => (resource.data ?? []).filter(row => (active === '' || String(row.is_active) === active) && (!search || `${row.code} ${row.name} ${'city' in row ? row.city : ''}`.toLocaleLowerCase('pt-BR').includes(search.toLocaleLowerCase('pt-BR')))).sort((a,b) => a.name.localeCompare(b.name, 'pt-BR')), [active, resource.data, search])
  const visible = rows.slice((page - 1) * pageSize, page * pageSize)
  const partners = kind === 'partners' ? visible as Partner[] : undefined
  const warehouses = kind === 'warehouses' ? visible as Warehouse[] : undefined
  function refresh() { void cache.invalidateQueries({ queryKey: ['operational-registry', companyId] }); void cache.invalidateQueries({ queryKey: ['partner-addresses', companyId] }); void cache.invalidateQueries({ queryKey: ['partner-recipients', companyId] }) }
  return <section className="md-page">
    <PageHeader title={kind === 'partners' ? 'Clientes, fornecedores e destinatários' : 'Armazéns e locais de carregamento'} subtitle={kind === 'partners' ? 'Relações comerciais separadas de destinatários e endereços de entrega.' : 'Estrutura operacional, fornecedores vinculados e regras informativas de agendamento.'}>{companyId && <Button onClick={() => setEditing({ kind })}>Cadastrar {kind === 'partners' ? 'parceiro' : 'armazém'}</Button>}</PageHeader>
    {!companyId ? <p className="md-state">Selecione uma empresa na barra superior.</p> : <div className="md-card">
      <div className="md-toolbar"><label>Pesquisar<input type="search" value={search} onChange={event => { setSearch(event.target.value); setPage(1) }} placeholder="Código, nome ou município" /></label><label>Situação<select value={active} onChange={event => { setActive(event.target.value); setPage(1) }}><option value="true">Ativos</option><option value="false">Inativos</option><option value="">Todos</option></select></label></div>
      {resource.isPending ? <ResourceState loading /> : resource.error ? <p role="alert" className="md-state">Não foi possível carregar os cadastros. <button type="button" onClick={() => resource.refetch()}>Tentar novamente</button></p> : !rows.length ? <p className="md-state">Nenhum cadastro encontrado para os filtros.</p> : kind === 'partners' ? <div className="md-table-scroll"><table className="md-table"><thead><tr><th>Código</th><th>Parceiro</th><th>Papéis</th><th>Identidade</th><th>Situação</th><th>Ações</th></tr></thead><tbody>{partners?.map(row => <tr key={row.id}><td>{row.code}</td><td><strong>{row.name}</strong><small>{row.tax_id ?? 'CNPJ não confirmado'}</small></td><td>{row.roles.join(', ')}</td><td><span className={`md-badge${row.identity_status === 'CONFIRMED' ? ' md-badge--active' : ''}`}>{row.identity_status === 'CONFIRMED' ? 'Confirmada' : 'Pendente'}</span></td><td>{row.is_active ? 'Ativo' : 'Inativo'}</td><td><div className="md-table-actions"><button type="button" onClick={() => setSelected(row)}>Ver destinos</button><button type="button" onClick={() => setEditing({ kind: 'partners', record: row })}>Editar</button></div></td></tr>)}</tbody></table></div> : <div className="md-table-scroll"><table className="md-table"><thead><tr><th>Código</th><th>Armazém</th><th>Município / UF</th><th>Fornecedores</th><th>Regras</th><th>Ações</th></tr></thead><tbody>{warehouses?.map(row => <tr key={row.id}><td>{row.code}</td><td><strong>{row.name}</strong><small>{row.operational_identifier}</small></td><td>{row.city} / {row.state}</td><td>{row.supplier_ids.length}</td><td>{row.scheduling_rules || 'Não informadas'}</td><td><button type="button" onClick={() => setEditing({ kind: 'warehouses', record: row })}>Editar</button></td></tr>)}</tbody></table></div>}
      <div className="md-pagination"><span>{rows.length} registro(s)</span><button type="button" disabled={page === 1} onClick={() => setPage(value => value - 1)}>Anterior</button><span>Página {page}</span><button type="button" disabled={page * pageSize >= rows.length} onClick={() => setPage(value => value + 1)}>Próxima</button></div>
    </div>}
    {selected && <dialog open className="md-registry-detail" aria-labelledby="partner-detail-title"><header><div><small>{selected.code}</small><h2 id="partner-detail-title">{selected.name}</h2></div><button type="button" onClick={() => setSelected(null)} aria-label="Fechar">×</button></header><section><div className="md-detail-heading"><h3>Destinatários</h3><Button variant="outline" onClick={() => setEditing({ kind: 'recipients', partnerId: selected.id })}>Adicionar</Button></div>{recipients.isPending ? <p>Carregando…</p> : recipients.data?.length ? <ul>{recipients.data.map(item => <li key={item.id}>{item.name} <span className="md-badge">{item.classification === 'PENDING' ? 'Classificação pendente' : item.classification}</span><button type="button" onClick={() => setEditing({ kind: 'recipients', record: item, partnerId: selected.id })}>Editar</button></li>)}</ul> : <p>Nenhum destinatário informado.</p>}<div className="md-detail-heading"><h3>Endereços de entrega</h3><Button variant="outline" onClick={() => setEditing({ kind: 'addresses', partnerId: selected.id })}>Adicionar</Button></div>{addresses.isPending ? <p>Carregando…</p> : addresses.data?.length ? <ul>{addresses.data.map(item => <li key={item.id}><strong>{item.location_name}</strong> — {item.city}/{item.state} {item.ibge_code && <small>IBGE {item.ibge_code}</small>} {item.is_incomplete && <span className="md-badge">Endereço incompleto</span>}<button type="button" onClick={() => setEditing({ kind: 'addresses', record: item, partnerId: selected.id })}>Editar</button></li>)}</ul> : <p>Nenhum endereço informado.</p>}</section></dialog>}
    {editing && companyId && <OperationalRegistryForm {...editing} companyId={companyId} partners={allPartners.data} recipients={recipients.data} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); refresh() }} />}
  </section>
}
