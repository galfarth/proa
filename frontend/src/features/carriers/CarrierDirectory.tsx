import { useState } from 'react'
import { Button } from '../../components/ui/Button'
import { ConfirmDialog } from '../master-data/ConfirmDialog'
import { useOrganization } from '../organization/useOrganization'
import { useResource } from '../quotation/api'
import { Field, Heading, State } from '../quotation/ui'
import '../quotation/quotation.css'
import './carriers.css'

type Carrier = { id: string; name: string; legal_name: string; tax_id: string | null; code: string; city: string; state: string; coverage_states: string[]; coverage_is_test: boolean; rntrc: string | null; source_note: string }
type CarrierPage = { items: Carrier[]; total: number; page_size: number }

export function CarrierDirectory() {
  const organization = useOrganization()
  const company = organization.activeCompany?.id, branch = organization.activeBranch?.id
  const [query, setQuery] = useState(''), [search, setSearch] = useState(''), [page, setPage] = useState(1), [selected, setSelected] = useState<string>()
  const scope = new URLSearchParams({ company_id: company ?? '', branch_id: branch ?? '' })
  const directory = useResource<CarrierPage>(company && branch ? `/carriers?${scope}&q=${encodeURIComponent(search)}&page=${page}` : null)
  const detail = useResource<Carrier>(selected && company && branch ? `/carriers/${selected}?${scope}` : null)
  return <section className="quote-page carrier-directory"><Heading title="Transportadoras" subtitle="Consulte os dados cadastrais disponíveis das transportadoras." />
    <form className="quote-panel carrier-search" onSubmit={event => { event.preventDefault(); setSearch(query.trim()); setPage(1) }}><Field label="Buscar por nome ou CNPJ" value={query} onChange={event => setQuery(event.target.value)} placeholder="Nome ou CNPJ" /><Button type="submit">Buscar</Button></form>
    {!company || !branch ? <p>Selecione uma empresa e filial para consultar as transportadoras.</p> : directory.loading || directory.error || !directory.data?.items.length ? <State loading={directory.loading} error={directory.error} retry={directory.reload}>Nenhuma transportadora encontrada.</State> : <section className="quote-panel"><p>{directory.data.total} transportadoras encontradas</p><div className="quote-table-wrap"><table className="quote-table"><thead><tr><th>Transportadora</th><th>CNPJ</th><th>Localidade</th><th>Cobertura cadastrada</th><th></th></tr></thead><tbody>{directory.data.items.map(carrier => <tr key={carrier.id}><td><strong>{carrier.name}</strong><p className="quote-caption">{carrier.source_note}</p></td><td>{carrier.tax_id || 'Não informado'}</td><td>{[carrier.city, carrier.state].filter(Boolean).join('/') || 'Não informada'}</td><td>{carrier.coverage_states?.join(', ') || 'Não informada'}</td><td><Button type="button" variant="outline" onClick={() => setSelected(carrier.id)}>Visualizar</Button></td></tr>)}</tbody></table></div><div className="quote-actions"><Button variant="outline" disabled={page === 1} onClick={() => setPage(value => value - 1)}>Anterior</Button><span>Página {page}</span><Button variant="outline" disabled={page * directory.data.page_size >= directory.data.total} onClick={() => setPage(value => value + 1)}>Próxima</Button></div></section>}
    {selected && <ConfirmDialog className="carrier-detail-dialog" role="dialog" label="Detalhes da transportadora" onClose={() => setSelected(undefined)}><div className="carrier-detail"><header className="carrier-detail-header"><div><span className="carrier-detail-eyebrow">CADASTRO DE TRANSPORTADORA</span><h2>{detail.data?.name ?? 'Detalhes da transportadora'}</h2></div><Button variant="outline" onClick={() => setSelected(undefined)}>Fechar</Button></header>{detail.loading || detail.error || !detail.data ? <State loading={detail.loading} error={detail.error} retry={detail.reload}>Dados indisponíveis.</State> : <><p className="quote-caption">{detail.data.source_note}</p><dl className="carrier-facts"><div><dt>Razão social</dt><dd>{detail.data.legal_name}</dd></div><div><dt>CNPJ</dt><dd>{detail.data.tax_id || 'Não informado'}</dd></div><div><dt>RNTRC</dt><dd>{detail.data.rntrc || 'Não informado'}</dd></div><div><dt>Município / UF</dt><dd>{[detail.data.city, detail.data.state].filter(Boolean).join(' / ') || 'Não informado'}</dd></div></dl><div className="carrier-detail-grid"><section><h3>Locais de atuação</h3><p>{detail.data.coverage_states?.length ? detail.data.coverage_states.join(', ') : 'Cobertura não informada.'}</p></section><section><h3>Documentos</h3><p>Nenhum documento disponível para este perfil.</p></section><section><h3>Seguros</h3><p>Informações não disponíveis.</p></section><section><h3>Licenças</h3><p>Informações não disponíveis.</p></section></div><section className="carrier-branches"><h3>Filiais</h3><p>Dados de filiais não disponíveis para este perfil.</p></section></>}</div></ConfirmDialog>}
  </section>
}
