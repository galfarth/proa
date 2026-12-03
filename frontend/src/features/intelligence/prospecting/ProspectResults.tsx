import { SortableHead } from '../../../components/ui/SortableHead'
import { useState } from 'react'
import { Button } from '../../../components/ui/Button'
import { Badge } from '../../../components/ui/Badge'
import { quantity } from '../../quotation/format'
import { ProspectDetails } from './ProspectDetails'
import type { Prospect, ProspectPage } from './types'

export function ProspectResults({ data, selected, onSelect, page, onPage, sort, onSort, onInvite, canInvite }: {
  data: ProspectPage; selected: Prospect[]; onSelect: (row: Prospect, value: boolean) => void
  page: number; onPage: (page: number) => void; sort: string; onSort: (sort: string) => void; onInvite: (rows: Prospect[]) => void; canInvite: boolean
}) {
  const [detail, setDetail] = useState<Prospect>()
  const pageSize = data.page_size ?? 20
  return <>
    <div className="prospect-results-table"><table className="quote-table"><caption className="sr-only">Transportadoras potenciais e evidências da busca</caption><SortableHead columns={[['', <span className="sr-only">Selecionar</span>], ['carrier', 'Transportadora'], ['evidence', 'Evidência de atendimento'], ['capacity', 'Capacidade e histórico'], ['', 'Ações']]} sort={sort} onSort={onSort} /><tbody>
      {data.items.map(row => <tr key={row.carrier_company_id}>
        <td data-label="Selecionar"><input type="checkbox" aria-label={`Selecionar ${row.carrier_name}`} disabled={row.can_invite === false} checked={selected.some(item => item.carrier_company_id === row.carrier_company_id)} onChange={event => onSelect(row, event.target.checked)} /></td>
        <td data-label="Transportadora"><strong>{row.carrier_name}</strong><p className="quote-caption">{row.tax_id ? `CNPJ ${row.tax_id}` : 'CNPJ não informado'}</p><p className="quote-caption">{[row.city, row.state].filter(Boolean).join('/') || 'Sede não informada'}</p>{row.rntrc && <p className="quote-caption">RNTRC {row.rntrc} • snapshot ANTT</p>}</td>
        <td data-label="Evidências"><div className="prospect-tags">{row.proposal_count > 0 ? <Badge status="OPEN">Histórico da filial</Badge> : <Badge status="PENDING">Confirmar atendimento</Badge>}{row.coverage_is_test && <Badge status="PENDING">Cobertura de teste</Badge>}</div><p>{row.coverage_states?.length ? `Cobertura ${row.coverage_is_test ? 'de teste' : 'declarada'}: ${row.coverage_states.join(', ')}` : 'Cobertura não informada'}</p>{row.explanation !== row.coverage_states?.join(', ') && <p className="quote-caption">{row.explanation}</p>}{row.unconfirmed_criteria?.map(note => <p className="prospect-unconfirmed" key={note}>{note}</p>)}</td>
        <td data-label="Capacidade e histórico"><p>{row.declared_capacity ? `${quantity(row.declared_capacity)} t declaradas` : 'Capacidade atual não informada'}</p><p className="quote-caption">{row.proposal_count} proposta(s) • {row.contract_count} contrato(s)</p>{row.historical_capacity && <p className="quote-caption">Histórica: {quantity(row.historical_capacity)} t</p>}<p className="quote-caption">{row.availability_note}</p></td>
        <td data-label="Ações"><div className="prospect-row-actions"><Button variant="outline" onClick={() => setDetail(row)}>Ver evidências</Button><Button disabled={!canInvite || row.can_invite === false} onClick={() => onInvite([row])}>Convidar para Bid</Button>{row.invitation_block_reason && <small>{row.invitation_block_reason}</small>}</div></td>
      </tr>)}
    </tbody></table></div>
    <nav className="prospect-pagination" aria-label="Paginação das transportadoras"><span>{(page - 1) * pageSize + 1}–{Math.min(page * pageSize, data.total)} de {data.total}</span><div className="quote-actions"><Button variant="outline" disabled={page === 1} onClick={() => onPage(page - 1)}>Anterior</Button><span>Página {page}</span><Button variant="outline" disabled={page * pageSize >= data.total} onClick={() => onPage(page + 1)}>Próxima</Button></div></nav>
    {detail && <ProspectDetails prospect={detail} onClose={() => setDetail(undefined)} />}
  </>
}
