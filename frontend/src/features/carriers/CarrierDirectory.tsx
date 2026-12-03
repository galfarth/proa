import { SortableHead } from '../../components/ui/SortableHead'
import { useState } from 'react'
import { Button } from '../../components/ui/Button'
import { cnpjLabel } from '../../utils/cnpj'
import { UFS } from '../../utils/uf'
import { ConfirmDialog } from '../master-data/ConfirmDialog'
import { useOrganization } from '../organization/useOrganization'
import { useResource } from '../quotation/api'
import { dateLabel, quantity } from '../quotation/format'
import { Heading, State } from '../quotation/ui'
import { RegistryBody, RegistryPagination, RegistryToolbar } from '../master-data/RegistryControls'
import { useDebouncedValue } from '../master-data/useDebouncedValue'
import '../master-data/master-data.css'
import '../quotation/quotation.css'
import './carriers.css'

type Relationship = { proposals: number; selected_proposals: number; contracts: number; active_contracts: number; ctes: number; transported_volume: string; invoices: number; divergent_invoices: number; last_operation: string | null }
type Carrier = { id: string; name: string; legal_name: string; tax_id: string | null; code: string; city: string; state: string; coverage_states: string[]; coverage_is_test: boolean; rntrc: string | null; source_note: string; relationship?: Relationship }
type CarrierPage = { items: Carrier[]; total: number; page_size: number }

const REGIONS: [string, string[]][] = [['Norte', ['AC', 'AM', 'AP', 'PA', 'RO', 'RR', 'TO']], ['Nordeste', ['AL', 'BA', 'CE', 'MA', 'PB', 'PE', 'PI', 'RN', 'SE']], ['Centro-Oeste', ['DF', 'GO', 'MS', 'MT']], ['Sudeste', ['ES', 'MG', 'RJ', 'SP']], ['Sul', ['PR', 'RS', 'SC']]]

/** "Todo o Brasil" instead of 27 UFs; otherwise the first few and how many more. */
function coverageSummary(states: string[] = []) {
  if (!states.length) return 'Não informada'
  if (UFS.every(uf => states.includes(uf))) return 'Todo o Brasil'
  return states.length > 6 ? `${states.slice(0, 6).join(', ')} +${states.length - 6}` : states.join(', ')
}

function relationLabel(history?: Relationship): { text: string; tone: string } {
  if (!history) return { text: '—', tone: 'none' }
  if (history.active_contracts) return { text: `${history.active_contracts} contrato(s) ativo(s)`, tone: 'active' }
  if (history.contracts) return { text: `${history.contracts} contrato(s)`, tone: 'past' }
  if (history.proposals) return { text: `${history.proposals} proposta(s)`, tone: 'proposal' }
  return { text: 'Sem histórico', tone: 'none' }
}

export function CarrierDirectory() {
  const organization = useOrganization()
  const company = organization.activeCompany?.id, branch = organization.activeBranch?.id
  const [search, setSearch] = useState(''), [page, setPage] = useState(1), [selected, setSelected] = useState<string>(), [historyOnly, setHistoryOnly] = useState(false), [sort, setSort] = useState('')
  const q = useDebouncedValue(search.trim(), 300)
  const scope = new URLSearchParams({ company_id: company ?? '', branch_id: branch ?? '' })
  const directory = useResource<CarrierPage>(company && branch ? `/carriers?${scope}&q=${encodeURIComponent(q)}&page=${page}${historyOnly ? '&history_only=true' : ''}${sort ? `&sort=${sort}` : ''}` : null)
  const detail = useResource<Carrier>(selected && company && branch ? `/carriers/${selected}?${scope}` : null)
  return <section className="md-page carrier-directory"><Heading title="Transportadoras" subtitle="Base cadastral (ANTT e plataforma) e o histórico de cada transportadora com a sua filial." />
    {!company || !branch ? <p className="md-state">Selecione uma empresa e filial para consultar as transportadoras.</p> : <div className="md-card">
      <RegistryToolbar search={search} placeholder="Nome ou CNPJ" onSearch={value => { setSearch(value); setPage(1) }} />
      <nav className="quote-tabs carrier-tabs" aria-label="Filtrar transportadoras">
        <button type="button" className={!historyOnly ? 'active' : ''} aria-pressed={!historyOnly} onClick={() => { setHistoryOnly(false); setPage(1) }}>Todas</button>
        <button type="button" className={historyOnly ? 'active' : ''} aria-pressed={historyOnly} onClick={() => { setHistoryOnly(true); setPage(1) }}>Com histórico na filial</button>
      </nav>
      <RegistryBody loading={directory.loading} error={directory.error} empty={!directory.data?.items.length} searching={!!q || historyOnly} onRetry={directory.reload}><table className="md-table carrier-table"><SortableHead columns={[['name', 'Transportadora'], ['location', 'Localidade'], ['coverage', 'Cobertura'], ['relationship', 'Relacionamento'], ['', <span className="sr-only">Ações</span>]]} sort={sort} onSort={value => { setSort(value); setPage(1) }} /><tbody>{directory.data?.items.map(carrier => {
        const relation = relationLabel(carrier.relationship)
        return <tr key={carrier.id}>
          <td><strong>{carrier.name}</strong><small>{carrier.tax_id ? `CNPJ ${cnpjLabel(carrier.tax_id)}` : 'CNPJ não informado'}{carrier.rntrc ? ` · RNTRC ${carrier.rntrc}` : ''}</small></td>
          <td>{[carrier.city, carrier.state].filter(Boolean).join('/') || 'Não informada'}</td>
          <td>{coverageSummary(carrier.coverage_states)}</td>
          <td><span className={`carrier-relation carrier-relation--${relation.tone}`}>{relation.text}</span>{carrier.relationship?.last_operation && <small>Última operação {dateLabel(carrier.relationship.last_operation)}</small>}</td>
          <td><div className="md-table-actions"><button type="button" aria-label={`Visualizar ${carrier.name}`} onClick={() => setSelected(carrier.id)}>Visualizar</button></div></td>
        </tr>
      })}</tbody></table></RegistryBody>
      <RegistryPagination total={directory.data?.total ?? 0} page={page} pageSize={directory.data?.page_size ?? 20} onPage={setPage} />
    </div>}
    {selected && <ConfirmDialog className="carrier-detail-dialog" role="dialog" label="Detalhes da transportadora" onClose={() => setSelected(undefined)}><div className="carrier-detail">
      <header className="carrier-detail-header"><div><span className="carrier-detail-eyebrow">CADASTRO DE TRANSPORTADORA</span><h2>{detail.data?.name ?? 'Detalhes da transportadora'}</h2>{detail.data && <p className="carrier-detail-sub">{detail.data.legal_name}{detail.data.tax_id ? ` · CNPJ ${cnpjLabel(detail.data.tax_id)}` : ''}</p>}</div><Button variant="outline" onClick={() => setSelected(undefined)}>Fechar</Button></header>
      {detail.loading || detail.error || !detail.data ? <State loading={detail.loading} error={detail.error} retry={detail.reload}>Dados indisponíveis.</State> : <CarrierDetail carrier={detail.data} />}
    </div></ConfirmDialog>}
  </section>
}

function CarrierDetail({ carrier }: { carrier: Carrier }) {
  const history = carrier.relationship
  const covered = new Set(carrier.coverage_states ?? [])
  const stats: [string, string, string?][] = history ? [
    ['Propostas recebidas', String(history.proposals), history.selected_proposals ? `${history.selected_proposals} selecionada(s)` : undefined],
    ['Contratos', String(history.contracts), history.active_contracts ? `${history.active_contracts} ativo(s)` : undefined],
    ['CT-es', String(history.ctes), Number(history.transported_volume) ? `${quantity(history.transported_volume)} transportados` : undefined],
    ['Faturas', String(history.invoices), history.divergent_invoices ? `${history.divergent_invoices} com divergência` : undefined],
  ] : []
  return <>
    <dl className="carrier-facts">
      <div><dt>RNTRC</dt><dd>{carrier.rntrc || 'Não informado'}</dd></div>
      <div><dt>Município / UF</dt><dd>{[carrier.city, carrier.state].filter(Boolean).join(' / ') || 'Não informado'}</dd></div>
      <div><dt>Código</dt><dd>{carrier.code}</dd></div>
      <div><dt>Fonte do cadastro</dt><dd>{carrier.source_note}</dd></div>
    </dl>
    <section className="carrier-section">
      <h3>Histórico com a sua filial</h3>
      {history && (history.proposals || history.contracts) ? <>
        <div className="carrier-stats">{stats.map(([label, value, hint]) => <article key={label}><small>{label}</small><strong>{value}</strong>{hint && <span>{hint}</span>}</article>)}</div>
        {history.last_operation && <p className="carrier-muted">Última operação em {dateLabel(history.last_operation)}.</p>}
      </> : <p className="carrier-muted">Ainda sem propostas ou contratos com esta filial. Convide-a em um Bid ou use a Prospecção para ver quem já atendeu a rota.</p>}
    </section>
    <section className="carrier-section">
      <h3>Cobertura declarada <small>{covered.size ? `${covered.size} de ${UFS.length} UFs` : 'não informada'}</small></h3>
      {covered.size > 0 && <div className="carrier-coverage">{REGIONS.map(([region, states]) => <div key={region}><span>{region}</span><div>{states.map(uf => <i key={uf} className={covered.has(uf) ? 'is-on' : ''} aria-label={`${uf}${covered.has(uf) ? ' atendida' : ''}`}>{uf}</i>)}</div></div>)}</div>}
    </section>
  </>
}
