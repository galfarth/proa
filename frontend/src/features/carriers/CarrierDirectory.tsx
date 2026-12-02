import { useState } from 'react'
import { Button } from '../../components/ui/Button'
import { ConfirmDialog } from '../master-data/ConfirmDialog'
import { useOrganization } from '../organization/useOrganization'
import { useResource } from '../quotation/api'
import { Heading, State } from '../quotation/ui'
import { RegistryBody, RegistryPagination, RegistryToolbar } from '../master-data/RegistryControls'
import { useDebouncedValue } from '../master-data/useDebouncedValue'
import '../master-data/master-data.css'
import '../quotation/quotation.css'
import './carriers.css'

type Carrier = { id: string; name: string; legal_name: string; tax_id: string | null; code: string; city: string; state: string; coverage_states: string[]; coverage_is_test: boolean; rntrc: string | null; source_note: string }
type CarrierPage = { items: Carrier[]; total: number; page_size: number }

export function CarrierDirectory() {
  const organization = useOrganization()
  const company = organization.activeCompany?.id, branch = organization.activeBranch?.id
  const [search, setSearch] = useState(''), [page, setPage] = useState(1), [selected, setSelected] = useState<string>()
  const q = useDebouncedValue(search.trim(), 300)
  const scope = new URLSearchParams({ company_id: company ?? '', branch_id: branch ?? '' })
  const directory = useResource<CarrierPage>(company && branch ? `/carriers?${scope}&q=${encodeURIComponent(q)}&page=${page}` : null)
  const detail = useResource<Carrier>(selected && company && branch ? `/carriers/${selected}?${scope}` : null)
  return <section className="md-page carrier-directory"><Heading title="Transportadoras" subtitle="Consulte os dados cadastrais disponíveis das transportadoras." />
    {!company || !branch ? <p className="md-state">Selecione uma empresa e filial para consultar as transportadoras.</p> : <div className="md-card">
      <RegistryToolbar search={search} placeholder="Nome ou CNPJ" onSearch={value => { setSearch(value); setPage(1) }} />
      <RegistryBody loading={directory.loading} error={directory.error} empty={!directory.data?.items.length} searching={!!q} onRetry={directory.reload}><table className="md-table"><thead><tr><th>Transportadora</th><th>CNPJ</th><th>Localidade</th><th>Cobertura cadastrada</th><th>Ações</th></tr></thead><tbody>{directory.data?.items.map(carrier => <tr key={carrier.id}><td><strong>{carrier.name}</strong><small>{carrier.source_note}</small></td><td>{carrier.tax_id || 'Não informado'}</td><td>{[carrier.city, carrier.state].filter(Boolean).join('/') || 'Não informada'}</td><td>{carrier.coverage_states?.join(', ') || 'Não informada'}</td><td><div className="md-table-actions"><button type="button" aria-label={`Visualizar ${carrier.name}`} onClick={() => setSelected(carrier.id)}>Visualizar</button></div></td></tr>)}</tbody></table></RegistryBody>
      <RegistryPagination total={directory.data?.total ?? 0} page={page} pageSize={directory.data?.page_size ?? 20} onPage={setPage} />
    </div>}
    {selected && <ConfirmDialog className="carrier-detail-dialog" role="dialog" label="Detalhes da transportadora" onClose={() => setSelected(undefined)}><div className="carrier-detail"><header className="carrier-detail-header"><div><span className="carrier-detail-eyebrow">CADASTRO DE TRANSPORTADORA</span><h2>{detail.data?.name ?? 'Detalhes da transportadora'}</h2></div><Button variant="outline" onClick={() => setSelected(undefined)}>Fechar</Button></header>{detail.loading || detail.error || !detail.data ? <State loading={detail.loading} error={detail.error} retry={detail.reload}>Dados indisponíveis.</State> : <><p className="quote-caption">{detail.data.source_note}</p><dl className="carrier-facts"><div><dt>Razão social</dt><dd>{detail.data.legal_name}</dd></div><div><dt>CNPJ</dt><dd>{detail.data.tax_id || 'Não informado'}</dd></div><div><dt>RNTRC</dt><dd>{detail.data.rntrc || 'Não informado'}</dd></div><div><dt>Município / UF</dt><dd>{[detail.data.city, detail.data.state].filter(Boolean).join(' / ') || 'Não informado'}</dd></div></dl><div className="carrier-detail-grid"><section><h3>Locais de atuação</h3><p>{detail.data.coverage_states?.length ? detail.data.coverage_states.join(', ') : 'Cobertura não informada.'}</p></section><section><h3>Documentos</h3><p>Nenhum documento disponível para este perfil.</p></section><section><h3>Seguros</h3><p>Informações não disponíveis.</p></section><section><h3>Licenças</h3><p>Informações não disponíveis.</p></section></div><section className="carrier-branches"><h3>Filiais</h3><p>Dados de filiais não disponíveis para este perfil.</p></section></>}</div></ConfirmDialog>}
  </section>
}
