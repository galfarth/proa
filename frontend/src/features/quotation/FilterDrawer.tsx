import { useEffect, useRef, useState } from 'react'
import { Button } from '../../components/ui/Button'
import { useResource } from './api'
import type { Filters, ListKind, Membership, Option } from './types'
import { Field } from './ui'
import { labels } from './format'
import { statuses } from './statuses'
import { SearchableSelect } from '../master-data/SearchableSelect'
import { useOrganization } from '../organization/useOrganization'
export function FilterDrawer({ kind, value, close, apply }: { kind: ListKind; value: Filters; close: () => void; apply: (value: Filters) => void }) {
  const org = useOrganization()
  const ref = useRef<HTMLDialogElement>(null)
  const [draft, setDraft] = useState(value)
  const members = useResource<Membership[]>(kind === 'demands' ? '/me/memberships' : null)
  const responsibles = useResource<Option[]>(kind === 'demands' ? '/quotation/responsibles' : null)
  const shippers = useResource<Option[]>(kind !== 'demands' ? '/quotation/shippers' : null)
  useEffect(() => { const dialog = ref.current; dialog?.showModal(); return () => dialog?.close() }, [])
  const set = (key: string, value: string) => setDraft(d => ({ ...d, [key]: value }))
  const input = (key: string, label: string, type = 'text') => <Field label={label} type={type} value={draft[key] ?? ''} onChange={e => set(key, e.target.value)} min={type === 'number' ? '0' : undefined} step={type === 'number' ? '0.001' : undefined} />
  const select = (key: string, label: string, options: Option[]) => <Field label={label}><select value={draft[key] ?? ''} onChange={e => set(key, e.target.value)}><option value="">Todos</option>{options.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}</select></Field>
  return <dialog ref={ref} className="quote-drawer" aria-labelledby="filter-title" onCancel={close} onClick={e => { if (e.target === e.currentTarget) close() }}><form onSubmit={e => { e.preventDefault(); apply(draft); close() }}>
    <div className="quote-drawer__heading"><header><h2 id="filter-title">Filtros {kind === 'demands' ? 'de demandas' : kind === 'opportunities' ? 'de oportunidades' : 'de propostas'}</h2><button type="button" onClick={close} aria-label="Fechar filtros">×</button></header><p className="quote-caption">Refine a consulta com os filtros abaixo.</p></div>
    <div className="quote-drawer__body">
    {select('status', 'Status', statuses[kind].map(id => ({ id, name: labels[id] })))}
    <p className="quote-caption">Empresa / filial: {org.activeCompany?.name} / {org.activeBranch?.name}</p>
    {kind !== 'demands' && select('shipper_company_id', 'Embarcador', shippers.data ?? [])}
    {(['origin_location_id', 'destination_location_id', 'product_id', 'route_id'] as const).map((field, i) => <SearchableSelect includeInactive key={field} resource={i < 2 ? 'locations' : i === 2 ? 'products' : 'routes'} label={['Origem', 'Destino', 'Produto', 'Rota'][i]} value={draft[field] ?? ''} companyId={org.activeCompany?.id} filters={kind === 'demands' ? {} : { context: kind, branch_id: org.activeBranch?.id }} onChange={r => set(field, r?.id ?? '')} />)}
    {kind === 'opportunities' ? <><fieldset><legend>Data de coleta</legend><div className="quote-pair">{input('loading_from', 'De', 'date')}{input('loading_to', 'Até', 'date')}</div></fieldset><fieldset><legend>Faixa de volume</legend><div className="quote-pair">{input('volume_min', 'Mínimo', 'number')}{input('volume_max', 'Máximo', 'number')}</div></fieldset><p className="quote-caption">Volume na unidade registrada em cada oportunidade.</p></> : <><fieldset><legend>{kind === 'proposals' ? 'Período de envio' : 'Período de criação'}</legend><div className="quote-pair">{input('date_from', 'De', 'date')}{input('date_to', 'Até', 'date')}</div></fieldset>{kind === 'demands' ? select('created_by', 'Responsável', responsibles.data ?? []) : <fieldset><legend>Faixa de valor (R$)</legend><div className="quote-pair">{input('value_min', 'Mínimo', 'number')}{input('value_max', 'Máximo', 'number')}</div></fieldset>}</>}
    {(members.error || responsibles.error || shippers.error) && <p role="alert">Não foi possível carregar as opções. Feche e tente novamente.</p>}
    </div>
    <footer className="quote-actions"><Button variant="outline" onClick={() => setDraft({})}>Limpar</Button><Button type="submit">Aplicar filtros</Button></footer>
  </form></dialog>
}
