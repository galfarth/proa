import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Button } from '../../components/ui/Button'
import { MaterialField } from '../../components/forms/MaterialField'
import { ApiError, apiRequest } from '../../services/api'
import { MunicipalitySelect, type Municipality } from '../intelligence/MunicipalitySelect'
import { useSmartValues } from './useSmartValues'
import { AddressLookup } from './forms/AddressLookup'
import { CnpjLookup } from '../integrations/CnpjLookup'
import { useMunicipalityAutofill } from '../integrations/useMunicipalityAutofill'
import type { MasterDataPayload } from './types'
import { useUnsavedChangesGuard } from '../safety/useUnsavedChangesGuard'

export type OperationalKind = 'partners' | 'recipients' | 'addresses' | 'warehouses'
export type OperationalRecord = Record<string, unknown> & { id?: string; code?: string; name?: string; is_active?: boolean }
type PartnerOption = { id: string; name: string; roles: string[] }
type RecipientOption = { id: string; name: string }
type Props = { kind: OperationalKind; companyId: string; record?: OperationalRecord; partnerId?: string; partners?: PartnerOption[]; recipients?: RecipientOption[]; onClose: () => void; onSaved: () => void }

const titles: Record<OperationalKind, string> = { partners: 'parceiro', recipients: 'destinatário', addresses: 'endereço', warehouses: 'armazém' }
const text = (value: unknown) => typeof value === 'string' ? value : ''
const bool = (value: unknown, fallback = true) => typeof value === 'boolean' ? value : fallback

export function OperationalRegistryForm({ kind, companyId, record, partnerId, partners = [], recipients = [], onClose, onSaved }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const { values, set, applyAuto, clearAuto, automatic } = useSmartValues<OperationalRecord>(() => ({ ...(kind === 'addresses' ? { country: 'BR' } : {}), ...record, company_id: companyId, partner_id: partnerId ?? record?.partner_id, is_active: bool(record?.is_active) }))
  const guard = useUnsavedChangesGuard(values)
  const close = () => { if (!busy) guard.requestLeave(onClose) }
  const { municipality, resolving, error: municipalityError } = useMunicipalityAutofill({ city: text(values.city), state: text(values.state), code: text(values.ibge_code), automatic: automatic.ibge_code === 'IBGE', enabled: kind === 'addresses' || kind === 'warehouses', applyAuto, clearAuto })
  function selectMunicipality(value: Municipality | null) { set('city', value?.city ?? ''); set('state', value?.state ?? ''); set('ibge_code', value?.ibge_code ?? null) }
  useEffect(() => { const node = ref.current; node?.showModal(); return () => node?.close() }, [])
  const field = (name: string, label: string, required = false, type = 'text') => <MaterialField label={label}><input type={type} required={required} value={text(values[name])} onChange={event => set(name, event.target.value)} /></MaterialField>
  async function save() {
    if (busy) return
    setBusy(true); setError('')
    const payload: OperationalRecord = { ...values, ...(municipality ? { city: municipality.city, state: municipality.state, ibge_code: municipality.ibge_code } : {}) }
    delete payload.id; delete payload.code; delete payload.created_at; delete payload.updated_at; delete payload.is_incomplete
    if (kind === 'warehouses') { delete payload.ibge_code; delete payload.partner_id; delete payload.contact_phone; delete payload.contact_email; payload.tax_id = text(payload.tax_id).replace(/[./\s-]/g, '').toUpperCase() }
    for (const key of ['latitude', 'longitude']) if (payload[key] === '') payload[key] = null
    if (record?.id) delete payload.company_id
    try {
      await apiRequest(`/operational/${kind}${record?.id ? `/${record.id}` : ''}`, { method: record?.id ? 'PATCH' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
      guard.markSaved(); onSaved()
    } catch (cause) {
      setError(cause instanceof ApiError && cause.status === 422 && cause.fieldErrors.tax_id ? 'CNPJ inválido. Confira os dígitos ou deixe o campo em branco.' : cause instanceof ApiError && cause.status === 409 ? 'Já existe um cadastro com estes dados.' : cause instanceof ApiError && cause.status === 422 ? 'Confira os campos e os vínculos informados.' : 'Não foi possível salvar o cadastro.')
    } finally { setBusy(false) }
  }
  const supplierIds = Array.isArray(values.supplier_ids) ? values.supplier_ids as string[] : []
  return createPortal(<dialog ref={ref} className="md-drawer app-shell" aria-labelledby="operational-form-title" onCancel={event => { event.preventDefault(); close() }}><form onSubmit={event => { event.preventDefault(); void save() }}>
    <header><div><p>CADASTROS OPERACIONAIS</p><h2 id="operational-form-title">{record ? 'Editar' : 'Cadastrar'} {titles[kind]}</h2></div><button type="button" onClick={close} disabled={busy} aria-label="Fechar">×</button></header>
    <p className="md-form-company">O código é gerado pelo backend e exibido após salvar.</p>
    <div className="md-form-grid">
      {record && <MaterialField label="Código"><input readOnly value={record.code ?? ''} /></MaterialField>}
      {field(kind === 'addresses' ? 'location_name' : 'name', kind === 'addresses' ? 'Nome do local' : 'Nome', true)}
      {kind === 'partners' && <>
        {field('legal_name', 'Razão social')}{field('trade_name', 'Nome fantasia')}{field('tax_id', 'CNPJ')}
        <CnpjLookup value={text(values.tax_id)} onKeyChange={() => clearAuto('CNPJ')} onResolved={data => applyAuto({ name: data.trade_name || data.legal_name, legal_name: data.legal_name, trade_name: data.trade_name }, 'CNPJ')} />
        <fieldset className="md-compatibility"><legend>Papéis</legend>{[['CUSTOMER','Cliente'],['SUPPLIER','Fornecedor'],['BILL_TO','Pessoa faturada']].map(([value,label]) => <label key={value}><input type="checkbox" checked={(Array.isArray(values.roles) ? values.roles : []).includes(value)} onChange={event => { const roles = Array.isArray(values.roles) ? values.roles as string[] : []; set('roles', event.target.checked ? [...roles, value] : roles.filter(item => item !== value)) }} />{label}</label>)}</fieldset>
        <MaterialField label="Validação de identidade"><select value={text(values.identity_status) || 'PENDING'} onChange={event => set('identity_status', event.target.value)}><option value="PENDING">Pendente</option><option value="CONFIRMED">Confirmada</option></select></MaterialField>
        <MaterialField className="md-field--wide" label="Procedência / observações"><textarea rows={3} value={text(values.source_note)} onChange={event => set('source_note', event.target.value)} /></MaterialField>
      </>}
      {kind === 'recipients' && <><MaterialField label="Classificação"><select value={text(values.classification) || 'PENDING'} onChange={event => set('classification', event.target.value)}><option value="PENDING">Pendente</option><option value="DELIVERY">Destinatário operacional</option><option value="LEGAL">Destinatário fiscal confirmado</option></select></MaterialField>{field('contact_phone','Telefone')}{field('contact_email','E-mail',false,'email')}</>}
      {kind === 'addresses' && <>
        <MaterialField label="Destinatário"><select value={text(values.recipient_id)} onChange={event => set('recipient_id', event.target.value || null)}><option value="">Sem destinatário vinculado</option>{recipients.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></MaterialField>
        <MaterialField label="Tipo"><select value={text(values.address_type) || 'DELIVERY'} onChange={event => set('address_type', event.target.value)}><option value="DELIVERY">Entrega</option><option value="BILLING">Cobrança</option><option value="OTHER">Outro</option></select></MaterialField>
        <div className="md-field--wide"><MunicipalitySelect label="Município / UF" required value={municipality} onChange={selectMunicipality} /></div>
        {field('postal_code','CEP')}{field('country','País')}{field('street','Logradouro')}{field('number','Número')}{field('complement','Complemento')}{field('district','Bairro')}{field('latitude','Latitude',false,'number')}{field('longitude','Longitude',false,'number')}{field('contact_name','Contato')}{field('contact_phone','Telefone')}
        <MaterialField className="md-field--wide" label="Observações de entrega"><textarea rows={3} value={text(values.delivery_notes)} onChange={event => set('delivery_notes', event.target.value)} /></MaterialField>
      </>}
      {kind === 'warehouses' && <>
        {field('tax_id','CNPJ do armazém')}
        {field('operational_identifier','Identificador operacional',true)}
        <p className="md-caption md-field--wide">Informe o CNPJ para preencher nome e endereço automaticamente. Para armazém sem CNPJ próprio, deixe em branco.</p>
        <MaterialField label="Operador responsável"><select value={text(values.operator_partner_id)} onChange={event => set('operator_partner_id', event.target.value || null)}><option value="">Não confirmado</option>{partners.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></MaterialField>
        <div className="md-field--wide"><MunicipalitySelect label="Município / UF" required value={municipality} onChange={selectMunicipality} /></div>
        {field('postal_code','CEP')}{field('street','Logradouro')}{field('number','Número')}{field('complement','Complemento')}{field('district','Bairro')}{field('latitude','Latitude',false,'number')}{field('longitude','Longitude',false,'number')}
        <fieldset className="md-compatibility"><legend>Fornecedores vinculados</legend>{partners.filter(item => item.roles.includes('SUPPLIER')).map(item => <label key={item.id}><input type="checkbox" checked={supplierIds.includes(item.id)} onChange={event => set('supplier_ids', event.target.checked ? [...supplierIds, item.id] : supplierIds.filter(id => id !== item.id))} />{item.name}</label>)}</fieldset>
        <MaterialField className="md-field--wide" label="Horário de funcionamento"><textarea rows={2} value={text(values.working_hours)} onChange={event => set('working_hours', event.target.value)} /></MaterialField>
        <MaterialField className="md-field--wide" label="Regras de agendamento"><textarea rows={2} value={text(values.scheduling_rules)} onChange={event => set('scheduling_rules', event.target.value)} /></MaterialField>
        <MaterialField className="md-field--wide" label="Restrições operacionais"><textarea rows={2} value={text(values.operational_restrictions)} onChange={event => set('operational_restrictions', event.target.value)} /></MaterialField>
        <MaterialField className="md-field--wide" label="Observações"><textarea rows={2} value={text(values.notes)} onChange={event => set('notes', event.target.value)} /></MaterialField>
      </>}
      {(kind === 'addresses' || kind === 'warehouses') && <div className="md-field--wide"><AddressLookup values={values as MasterDataPayload} set={set} applyAuto={applyAuto} clearAuto={clearAuto} automatic={automatic} companyId={companyId} />{resolving && <p role="status">Identificando município no IBGE…</p>}{municipalityError && <p role="status">Não foi possível identificar o município automaticamente. Selecione Município / UF.</p>}</div>}
      <label className="md-active-toggle"><input type="checkbox" checked={bool(values.is_active)} onChange={event => set('is_active', event.target.checked)} />Cadastro ativo</label>
    </div>
    {error && <p role="alert" className="md-error">{error}</p>}
    <footer><Button variant="outline" onClick={close} disabled={busy}>Cancelar</Button><Button type="submit" disabled={busy}>{busy ? 'Salvando…' : 'Salvar cadastro'}</Button></footer>
  </form></dialog>, document.body)
}
