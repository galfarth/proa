import { Button } from '../../components/ui/Button'
import { dateLabel, money, quantity } from './format'
import type { ComparisonProposal } from './types'
import { Badge } from './ui'
export function ComparisonTable({ proposals, onSelect, onClose }: { proposals: ComparisonProposal[]; onSelect: (p: ComparisonProposal) => void; onClose: () => void }) {
  return <section className="quote-comparison" aria-label="Comparação de propostas"><div className="quote-heading"><h2>Comparação de propostas</h2><Button variant="outline" onClick={onClose}>Fechar comparação</Button></div><div className="quote-table-wrap" tabIndex={0} role="region" aria-label="Tabela comparativa"><table className="quote-table"><thead><tr><th scope="col">Condição</th>{proposals.map(p => <th scope="col" key={p.id}>{p.carrier_name}</th>)}</tr></thead><tbody>{[
    ['Valor total', (p: ComparisonProposal) => money(p.freight_value)],
    ['Preço/t', (p: ComparisonProposal) => money(p.price_per_ton)],
    ['Diferença para menor preço vigente', (p: ComparisonProposal) => money(p.difference_from_lowest)],
    ['Capacidade', (p: ComparisonProposal) => `${quantity(p.available_capacity)} ${p.demand.unit}`],
    ['Veículo', (p: ComparisonProposal) => p.vehicle_type || 'Não informado'],
    ['Disponibilidade', (p: ComparisonProposal) => dateLabel(p.loading_availability)],
    ['Validade', (p: ComparisonProposal) => dateLabel(p.validity_date)],
  ].map(([label, value]) => <tr key={label as string}><th scope="row">{label as string}</th>{proposals.map(p => <td key={p.id}>{(value as (p: ComparisonProposal) => string)(p)}</td>)}</tr>)}<tr><th scope="row">Status</th>{proposals.map(p => <td key={p.id}><Badge status={p.status} /></td>)}</tr><tr><th scope="row">Indicadores objetivos</th>{proposals.map(p => <td key={p.id}>{p.is_lowest_price && <small>Menor preço</small>}{p.is_price_tied && <small>Empate de valor</small>}{p.is_highest_capacity && <small>Maior capacidade</small>}</td>)}</tr><tr><th scope="row">Decisão</th>{proposals.map(p => <td key={p.id}><Button disabled={!p.can_select} onClick={() => onSelect(p)}>Selecionar</Button></td>)}</tr></tbody></table></div><p className="quote-caption">Indicadores calculados entre propostas vigentes. Empates permanecem disponíveis para decisão do Embarcador.</p></section>
}
