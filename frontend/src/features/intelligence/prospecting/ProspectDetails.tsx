import { Button } from '../../../components/ui/Button'
import { ConfirmDialog } from '../../master-data/ConfirmDialog'
import { quantity } from '../../quotation/format'
import type { Prospect } from './types'

export function ProspectDetails({ prospect, onClose }: { prospect: Prospect; onClose: () => void }) {
  return <ConfirmDialog role="dialog" label="Evidências da transportadora" className="prospect-detail-dialog" onClose={onClose}>
    <header className="prospect-section-heading"><div><span className="intel-eyebrow">CADASTRO E EVIDÊNCIAS</span><h2>{prospect.carrier_name}</h2></div><Button variant="outline" onClick={onClose}>Fechar</Button></header>
    <dl className="quote-facts">
      <div><dt>Razão social</dt><dd>{prospect.legal_name || 'Não informada'}</dd></div>
      <div><dt>CNPJ</dt><dd>{prospect.tax_id || 'Não informado'}</dd></div>
      <div><dt>RNTRC do cadastro</dt><dd>{prospect.rntrc || 'Não informado'}</dd></div>
      <div><dt>Sede cadastrada</dt><dd>{[prospect.city, prospect.state].filter(Boolean).join('/') || 'Não informada'}</dd></div>
      <div><dt>Cobertura {prospect.coverage_is_test ? 'de teste' : 'declarada'}</dt><dd>{prospect.coverage_states?.join(', ') || 'Não informada'}</dd></div>
      <div><dt>Tipos de veículo declarados</dt><dd>{prospect.vehicle_types?.join(', ') || 'Não informados'}</dd></div>
      <div><dt>Maior capacidade declarada nos critérios</dt><dd>{prospect.declared_capacity ? `${quantity(prospect.declared_capacity)} t` : 'Não informada'}</dd></div>
      <div><dt>Maior capacidade no histórico consultado</dt><dd>{prospect.historical_capacity ? `${quantity(prospect.historical_capacity)} t` : 'Não informada'}</dd></div>
    </dl>
    <h3>Por que aparece nesta busca</h3>
    <ul className="prospect-evidence-list">{prospect.evidence?.length ? prospect.evidence.map(item => <li key={item.kind}><strong>{item.label}</strong><p>{item.detail}</p></li>) : <li>{prospect.explanation}</li>}</ul>
    {prospect.routes.length > 0 && <><h3>Rotas no histórico desta filial</h3><ul>{prospect.routes.map(route => <li key={route}>{route}</li>)}</ul></>}
    <h3>O que precisa ser confirmado</h3><p>{prospect.availability_note}</p>
    {(prospect.limitations?.length || prospect.unconfirmed_criteria?.length) ? <ul>{[...new Set([...(prospect.unconfirmed_criteria ?? []), ...(prospect.limitations ?? [])])].map(note => <li key={note}>{note}</li>)}</ul> : <p>Cobertura, capacidade e atendimento à operação devem ser reconfirmados na cotação.</p>}
    <p className="quote-caption">Esta consulta não verifica homologação, seguros ou situação atual do RNTRC. A capacidade apresentada não é soma da frota nem reserva de veículo.</p>
    {prospect.invitation_block_reason && <p role="status">{prospect.invitation_block_reason}</p>}
  </ConfirmDialog>
}
