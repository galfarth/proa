import { useEffect, useRef, useState } from 'react'
import { Button } from '../../components/ui/Button'
import { Field } from '../quotation/ui'
import { useResource } from '../quotation/api'
import type { Option } from '../quotation/types'
import { contractStatuses } from './types'
export function ContractFilters({ carrier, value, close, apply }: { carrier: boolean; value: Record<string, string>; close: () => void; apply: (v: Record<string, string>) => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const [draft, setDraft] = useState(value)
  const parties = useResource<Option[]>(carrier ? '/quotation/shippers' : '/quotation/carriers')
  useEffect(() => { ref.current?.showModal() }, [])
  const set = (key: string, value: string) => setDraft(d => ({ ...d, [key]: value }))
  return <dialog ref={ref} className="quote-drawer" aria-label="Filtros de contratos" onCancel={close}><form onSubmit={e => { e.preventDefault(); apply(draft); close() }}><header className="quote-drawer__heading"><h2>Filtros — Contratos</h2><button type="button" onClick={close} aria-label="Fechar filtros">×</button></header><div className="quote-drawer__body"><Field label={carrier ? 'Embarcador' : 'Transportadora'}><select aria-label={carrier ? 'Embarcador' : 'Transportadora'} value={draft[carrier ? 'company_id' : 'carrier_company_id'] || ''} onChange={e => set(carrier ? 'company_id' : 'carrier_company_id', e.target.value)}><option value="">Todos</option>{parties.data?.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field><Field label="Rota" value={draft.route || ''} onChange={e => set('route', e.target.value)} /><Field label="Produto" value={draft.product || ''} onChange={e => set('product', e.target.value)} /><Field label="Status"><select aria-label="Status" value={draft.status || ''} onChange={e => set('status', e.target.value)}><option value="">Todos</option>{Object.entries(contractStatuses).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field><Field label="Vigência — início" type="date" value={draft.date_from || ''} onChange={e => set('date_from', e.target.value)} /><Field label="Vigência — fim" type="date" value={draft.date_to || ''} onChange={e => set('date_to', e.target.value)} /></div><footer className="quote-actions"><Button variant="outline" onClick={() => setDraft({})}>Limpar</Button><Button type="submit">Aplicar filtros</Button></footer></form></dialog>
}
