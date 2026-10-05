import { useEffect, useRef, useState } from 'react'
import { Button } from '../../components/ui/Button'
import { useResource } from '../quotation/api'
import { Field, State } from '../quotation/ui'
import type { Option } from '../quotation/types'
import { auditRules, auditStatuses } from './types'

export function AuditFilters({ value, close, apply }: { value: Record<string, string>; close: () => void; apply: (value: Record<string, string>) => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const [draft, setDraft] = useState(value)
  const carriers = useResource<Option[]>('/quotation/carriers')
  const people = useResource<Option[]>('/quotation/responsibles')
  useEffect(() => { ref.current?.showModal() }, [])
  const set = (key: string, value: string) => setDraft(previous => ({ ...previous, [key]: value }))
  return <dialog ref={ref} className="quote-drawer" aria-label="Filtros de auditorias" onCancel={close}>
    <form onSubmit={event => { event.preventDefault(); apply(Object.fromEntries(Object.entries(draft).filter(([, value]) => value))); close() }}>
      <header className="quote-drawer__heading"><h2>Filtros — Auditorias</h2><button type="button" aria-label="Fechar filtros" onClick={close}>×</button></header>
      <div className="quote-drawer__body">
        {carriers.error && <State error={carriers.error} retry={carriers.reload} />}
        {people.error && <State error={people.error} retry={people.reload} />}
        <Field label="Transportadora"><select aria-label="Transportadora" value={draft.carrier_company_id ?? ''} onChange={event => set('carrier_company_id', event.target.value)}><option value="">Todas</option>{carriers.data?.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>
        <Field label="Responsável"><select aria-label="Responsável" value={draft.responsible_id ?? ''} onChange={event => set('responsible_id', event.target.value)}><option value="">Todos</option>{people.data?.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>
        <Field label="Status da auditoria"><select aria-label="Status da auditoria" value={draft.status ?? ''} onChange={event => set('status', event.target.value)}><option value="">Todos</option>{Object.entries(auditStatuses).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></Field>
        <Field label="Classificação da divergência"><select aria-label="Classificação da divergência" value={draft.classification ?? ''} onChange={event => set('classification', event.target.value)}><option value="">Todas</option>{Object.entries(auditRules).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></Field>
        <Field label="Análise — início" type="date" value={draft.date_from ?? ''} max={draft.date_to || undefined} onChange={event => set('date_from', event.target.value)} />
        <Field label="Análise — fim" type="date" value={draft.date_to ?? ''} min={draft.date_from || undefined} onChange={event => set('date_to', event.target.value)} />
        <Field label="Impacto mínimo (R$)" type="number" min="0" step="0.01" value={draft.impact_min ?? ''} onChange={event => set('impact_min', event.target.value)} />
        <Field label="Impacto máximo (R$)" type="number" min={draft.impact_min || '0'} step="0.01" value={draft.impact_max ?? ''} onChange={event => set('impact_max', event.target.value)} />
        <p className="quote-caption">A faixa de impacto considera somente análises com valor calculável.</p>
      </div>
      <footer className="quote-actions"><Button variant="outline" onClick={() => setDraft({})}>Limpar</Button><Button type="submit">Aplicar filtros</Button></footer>
    </form>
  </dialog>
}
