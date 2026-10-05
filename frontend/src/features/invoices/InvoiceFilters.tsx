import { useEffect, useRef, useState } from 'react'
import { Button } from '../../components/ui/Button'
import { Field } from '../quotation/ui'
import { useResource } from '../quotation/api'
import type { Option } from '../quotation/types'
import { invoiceStatuses } from './types'
import { validationLabels } from '../ctes/types'
export function InvoiceFilters({ value, close, apply }: { value: Record<string, string>; close: () => void; apply: (v: Record<string, string>) => void }) {
  const ref = useRef<HTMLDialogElement>(null); const [draft, setDraft] = useState(value)
  const parties = useResource<Option[]>('/quotation/carriers')
  useEffect(() => { ref.current?.showModal() }, [])
  const set = (key: string, value: string) => setDraft(d => ({ ...d, [key]: value }))
  return <dialog ref={ref} className="quote-drawer" aria-label="Filtros de faturas" onCancel={close}><form onSubmit={e => { e.preventDefault(); apply(Object.fromEntries(Object.entries(draft).filter(([, v]) => v))); close() }}><header className="quote-drawer__heading"><h2>Filtros — Faturas</h2><button type="button" onClick={close} aria-label="Fechar filtros">×</button></header><div className="quote-drawer__body"><Field label="Transportadora"><select aria-label="Transportadora" value={draft.carrier_company_id || ''} onChange={e => set('carrier_company_id', e.target.value)}><option value="">Todas</option>{parties.data?.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>{[['date_from', 'Emissão — início'], ['date_to', 'Emissão — fim'], ['due_from', 'Vencimento — início'], ['due_to', 'Vencimento — fim']].map(([key, label]) => <Field key={key} label={label} type="date" value={draft[key] || ''} onChange={e => set(key, e.target.value)} />)}{[['status', 'Status', invoiceStatuses], ['cte_validation_status', 'Situação dos CT-es', validationLabels]].map(([key, label, values]) => <Field key={String(key)} label={String(label)}><select aria-label={String(label)} value={draft[String(key)] || ''} onChange={e => set(String(key), e.target.value)}><option value="">Todos</option>{Object.entries(values).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>)}</div><footer className="quote-actions"><Button variant="outline" onClick={() => setDraft({})}>Limpar</Button><Button type="submit">Aplicar filtros</Button></footer></form></dialog>
}
