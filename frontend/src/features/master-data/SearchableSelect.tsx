import { Loading } from '../../components/feedback/Loading'
import { MaterialField } from '../../components/forms/MaterialField'
import { useEffect, useId, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '../auth/hooks/useAuth'
import { useOrganization } from '../organization/useOrganization'
import { listCatalog, getCatalogRecord, catalogError, type CatalogParams } from './api'
import { isGlobalResource, locationTypeLabels, recordLabel, type MasterDataRecord, type MasterDataResource } from './types'
import { useDebouncedValue } from './useDebouncedValue'
import { FormDrawer } from './FormDrawer'
import './master-data.css'

type Props = { resource: MasterDataResource; label: string; value: string; onChange: (record: MasterDataRecord | null) => void; companyId?: string; required?: boolean; disabled?: boolean; allowCreate?: boolean; includeInactive?: boolean; filters?: CatalogParams; error?: string; emptyMessage?: string }
// Open the list when the field is reached with Tab, not when a form moves focus
// to a pending field (the popup would cover the other messages).
let tabbing = false
if (typeof document !== 'undefined') {
  document.addEventListener('keydown', event => { tabbing = event.key === 'Tab' }, true)
  document.addEventListener('pointerdown', () => { tabbing = false }, true)
}

export function SearchableSelect({ resource, label, value, onChange, companyId, required, disabled, allowCreate = false, includeInactive = false, filters = {}, error, emptyMessage = 'Nenhum resultado encontrado.' }: Props) {
  const { profile } = useAuth()
  const org = useOrganization()
  const cache = useQueryClient()
  const id = useId()
  const input = useRef<HTMLInputElement>(null)
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [highlight, setHighlight] = useState(0)
  const [creating, setCreating] = useState(false)
  const q = useDebouncedValue(search, 300)
  const company = companyId ?? org.activeCompany?.id
  const params = { ...filters, ...(!isGlobalResource(resource) ? { company_id: company } : {}) }
  const enabled = !disabled && (isGlobalResource(resource) || !!company)
  const selected = useQuery({ queryKey: ['catalog', profile?.id, company, resource, 'selected', value, params], enabled: !!value && enabled,
    queryFn: ({ signal }) => getCatalogRecord(resource, value, params, signal) })
  const options = useQuery({ queryKey: ['catalog', profile?.id, company, resource, 'lookup', q, page, includeInactive, params], enabled: enabled && open,
    queryFn: ({ signal }) => listCatalog(resource, { ...params, q, page, page_size: 20, active: includeInactive ? undefined : true }, signal) })
  useEffect(() => { input.current?.setCustomValidity(required && !value ? 'Selecione um cadastro da lista.' : '') }, [required, value])
  function choose(record: MasterDataRecord | null) { onChange(record); setOpen(false); setSearch(''); input.current?.focus() }
  const searching = search !== q || options.isFetching
  const items = searching ? [] : options.data?.items ?? []
  return <div className="md-select" onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false) }}>
    <MaterialField htmlFor={id} label={label} error={error}>
    <div className="md-select__control"><input ref={input} id={id} aria-label={label} role="combobox" autoComplete="off" aria-autocomplete="list" aria-expanded={open} aria-controls={`${id}-options`} aria-activedescendant={open && items[highlight] ? `${id}-${items[highlight].id}` : undefined} required={required} disabled={!enabled}
      value={open ? search : selected.data ? recordLabel(selected.data) : value ? 'Carregando seleção…' : ''} placeholder="Pesquisar código ou nome" onFocus={() => { if (!value && tabbing) setOpen(true) }} onClick={() => setOpen(true)} onChange={e => { setSearch(e.target.value); setPage(1); setHighlight(0); setOpen(true) }}
      onKeyDown={e => {
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); setOpen(true); setHighlight(h => Math.max(0, Math.min(items.length - 1, h + (e.key === 'ArrowDown' ? 1 : -1)))) }
        if (e.key === 'Tab') setOpen(false)
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setOpen(false) }
        if (e.key === 'Enter' && open) { e.preventDefault(); if (items[highlight]) choose(items[highlight]) }
      }} />{value && !required && <button type="button" aria-label={`Limpar ${label}`} disabled={disabled} onClick={() => choose(null)}>×</button>}</div></MaterialField>
    {selected.data && !selected.data.is_active && <small>Cadastro inativo • referência preservada</small>}
    {selected.error && <p className="md-error" role="alert">{catalogError(selected.error)} <button type="button" onClick={() => { void selected.refetch() }}>Tentar novamente</button></p>}
    {open && <div className="md-select__popup">
      {options.isPending || searching ? <Loading compact title="Carregando…" message="" /> : options.error ? <p role="alert">{catalogError(options.error)} <button type="button" onClick={() => { void options.refetch() }}>Tentar novamente</button></p> : <>
        <div id={`${id}-options`} role="listbox" aria-label={label}>{items.map((record, index) => <button type="button" tabIndex={-1} role="option" id={`${id}-${record.id}`} aria-selected={record.id === value} className={index === highlight ? 'md-select__option--focused' : ''} key={record.id} onMouseDown={e => e.preventDefault()} onClick={() => choose(record)}><span>{recordLabel(record)}{!record.is_active ? ' • Inativo' : ''}</span>{record.city && <small>{record.city} / {record.state}{record.location_type && record.location_type !== 'OTHER' && ` • ${locationTypeLabels[record.location_type]}`}</small>}</button>)}</div>
        {!items.length && <p role="status">{emptyMessage}</p>}
        {!items.length && allowCreate && !isGlobalResource(resource) && profile?.profile_type === 'SHIPPER' && <button type="button" className="md-quick-create" onClick={() => { setCreating(true); setOpen(false) }}>Cadastrar novo…</button>}
        {(options.data?.total ?? 0) > 20 && <div className="md-pagination"><button type="button" disabled={page === 1} onClick={() => { setHighlight(0); setPage(p => p - 1) }}>Anterior</button><span>Página {page}</span><button type="button" disabled={page * 20 >= (options.data?.total ?? 0)} onClick={() => { setHighlight(0); setPage(p => p + 1) }}>Próxima</button></div>}
      </>}
    </div>}
    {creating && company && <FormDrawer resource={resource} companyId={company} initialName={search} onClose={() => { setCreating(false); input.current?.focus() }} onSaved={record => {
      void cache.invalidateQueries({ queryKey: ['catalog', profile?.id, company, resource] }); onChange(record); setCreating(false); setSearch(''); setOpen(false); requestAnimationFrame(() => input.current?.focus())
    }} />}
  </div>
}
