import { FleetPanel } from '../fleet/FleetPanel'
import { useCallback, useRef, useState } from 'react'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { AddressLookup } from '../master-data/forms/AddressLookup'
import type { MasterDataPayload } from '../master-data/types'
import { useOrganization } from '../organization/useOrganization'
import { request, useResource } from '../quotation/api'
import { Field, Heading, State } from '../quotation/ui'
import { ActionReviewDialog } from '../safety/ActionReviewDialog'
import { useUnsavedChangesGuard } from '../safety/useUnsavedChangesGuard'
import '../quotation/quotation.css'
export type CompanyView = { id: string; code?: string; legal_name: string; trade_name: string; tax_id: string | null; company_type: string; is_active: boolean; details: Record<string, string | string[]>; branches: { id: string; code: string; name: string; tax_id?: string | null; city: string; state: string; is_active: boolean }[]; vehicle_types: { id: string; name: string; is_active: boolean }[] }
export function CompanyPage() {
  const org = useOrganization()
  const company = useResource<CompanyView>(org.activeCompany ? `/companies/${org.activeCompany.id}` : null)
  if (company.loading || company.error || !company.data) return <State loading={company.loading} error={company.error} retry={company.reload}>Selecione sua empresa.</State>
  return <CompanyForm key={org.scopeKey} initial={company.data} />
}
function CompanyForm({ initial }: { initial: CompanyView }) {
  const values = Object.fromEntries(Object.entries(initial.details).filter(([,v]) => typeof v === 'string')) as Record<string,string>
  const [form, setForm] = useState<Record<string, string>>(values), [coverage, setCoverage] = useState((initial.details.coverage_states as string[] ?? []).join(', ')), [vehicles, setVehicles] = useState(initial.vehicle_types.map(v => v.id))
  const [review, setReview] = useState(false), [saved, setSaved] = useState(false)
  const touched = useRef(new Set<string>())
  const catalogs = useResource<{ items: { id: string; name: string; code: string }[] }>('/vehicle-types?active=true&page_size=100')
  const guard = useUnsavedChangesGuard({ form, coverage, vehicles })
  function set(key: string, value: string) { touched.current.add(key); setForm(f => ({ ...f, [key]: value })); setSaved(false) }
  const applyAuto = useCallback((suggestions: MasterDataPayload) => setForm(current => { const next = { ...current }; for (const [key,value] of Object.entries(suggestions)) if (key !== 'name' && !touched.current.has(key) && !next[key] && value != null) next[key] = String(value); return next }), [])
  return <section className="quote-page"><Heading title="Minha empresa" subtitle="Dados empresariais, filiais, contatos e cobertura da transportadora." /><section className="quote-panel"><h2>{initial.trade_name}</h2>{initial.code && <p className="quote-caption">Código: {initial.code}</p>}<p>{initial.legal_name} • CNPJ {initial.tax_id || 'Não informado'}</p><Badge status={initial.is_active ? 'ACTIVE' : 'CANCELLED'}>{initial.is_active ? 'Ativo' : 'Inativo'}</Badge><p className="quote-caption">Identificação jurídica e CNPJ são mantidos pela Administração.</p></section>
    <form className="quote-panel" onSubmit={e => { e.preventDefault(); setReview(true) }}><h2>Endereço e contato</h2><div className="quote-grid">{[['postal_code','CEP'],['street','Logradouro'],['number','Número'],['complement','Complemento'],['district','Bairro'],['city','Cidade'],['state','UF'],['contact_name','Contato'],['contact_email','E-mail de contato'],['contact_phone','Telefone']].map(([key,label]) => <Field key={key} label={label} value={form[key] ?? ''} maxLength={key === 'postal_code' ? 8 : key === 'state' ? 2 : undefined} type={key === 'contact_email' ? 'email' : 'text'} onChange={e => set(key,e.target.value)} />)}</div>
      <AddressLookup values={{ ...form, tax_id: initial.tax_id ?? '' }} set={(key,value) => set(key,String(value ?? ''))} companyId={initial.id} applyAuto={applyAuto} />
      <Field label="Estados de cobertura (UF, separados por vírgula)" value={coverage} onChange={e => setCoverage(e.target.value.toUpperCase())} />
      <fieldset><legend>Tipos de veículo</legend>{catalogs.loading || catalogs.error ? <State loading={catalogs.loading} error={catalogs.error} retry={catalogs.reload} /> : catalogs.data?.items.map(v => <label key={v.id} style={{ display: 'block', padding: '6px 0' }}><input type="checkbox" checked={vehicles.includes(v.id)} onChange={e => setVehicles(old => e.target.checked ? [...old,v.id] : old.filter(id => id !== v.id))} /> {v.code} • {v.name}</label>)}</fieldset>
      <div className="quote-actions"><Button type="submit" disabled={!guard.dirty}>Revisar alterações</Button></div>{saved && <p role="status">Cadastro atualizado.</p>}
    </form><section className="quote-panel"><h2>Filiais autorizadas</h2>{initial.branches.map(b => <p key={b.id}><small>{b.code} • </small><strong>{b.name}</strong> • {b.city}/{b.state} • {b.is_active ? 'Ativa' : 'Inativa'}</p>)}</section>
    <FleetPanel companyId={initial.id} />
    {review && <ActionReviewDialog title="Atualizar dados da empresa" confirmLabel="Salvar alterações" onClose={() => setReview(false)} onConfirm={async () => { await request(`/companies/${initial.id}/details`, { ...form, coverage_states: coverage.split(',').map(v => v.trim()).filter(Boolean), vehicle_type_ids: vehicles }, 'PUT'); guard.markSaved(); setReview(false); setSaved(true) }}><p>{initial.trade_name}: endereço, contato, cobertura e tipos de veículo serão atualizados. Revise os dados sugeridos pelo CEP/CNPJ.</p></ActionReviewDialog>}
  </section>
}
