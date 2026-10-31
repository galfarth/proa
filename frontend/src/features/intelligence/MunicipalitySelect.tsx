import { useEffect, useId, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { MaterialField } from '../../components/forms/MaterialField'
import { Loading } from '../../components/feedback/Loading'
import { errorMessage, request } from '../quotation/api'
import { useDebouncedValue } from '../master-data/useDebouncedValue'

export type Municipality = { id: string; code: string; name: string; city: string; state: string; ibge_code: string; is_active: true }
type Option = { ibge_code: string; name: string; state: string }
type Props = { label: string; value?: Municipality; onChange: (value: Municipality | null) => void; disabled?: boolean; required?: boolean }

export function MunicipalitySelect({ label, value, onChange, disabled, required = true }: Props) {
  const id = useId()
  const root = useRef<HTMLDivElement>(null)
  const [search, setSearch] = useState('')
  const [open, setOpen] = useState(false)
  const [highlight, setHighlight] = useState(0)
  const term = useDebouncedValue(search, 250)
  const lookup = useQuery({
    queryKey: ['ibge-municipalities', term.trim()],
    enabled: open && term.trim().length >= 2,
    staleTime: 24 * 60 * 60 * 1000,
    retry: false,
    queryFn: ({ signal }) => request<{ items: Option[] }>(`/integrations/municipalities?query=${encodeURIComponent(term.trim())}`, undefined, undefined, signal),
  })
  const options = lookup.data?.items ?? []
  const loading = lookup.isFetching
  const error = lookup.error ? errorMessage(lookup.error) : ''

  useEffect(() => {
    function close(event: MouseEvent) { if (!root.current?.contains(event.target as Node)) setOpen(false) }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [])

  function choose(option: Option) {
    onChange({ id: option.ibge_code, code: `IBGE-${option.ibge_code}`, ibge_code: option.ibge_code, city: option.name, name: `${option.name}/${option.state}`, state: option.state, is_active: true })
    setSearch(''); setOpen(false)
  }

  return <div ref={root} className="md-select intelligence-municipality">
    <MaterialField htmlFor={id} label={label} helper="Município do cadastro oficial do IBGE.">
      <div className="md-select__control">
        <input id={id} role="combobox" aria-label={label} aria-expanded={open} aria-controls={`${id}-options`} aria-activedescendant={open && options[highlight] ? `${id}-${options[highlight].ibge_code}` : undefined} aria-autocomplete="list" autoComplete="off" required={required} disabled={disabled}
          value={open && search ? search : value?.name ?? ''} placeholder="Digite pelo menos 2 letras" onFocus={() => { if (!value) { setSearch(''); setOpen(true) } }} onClick={() => { setSearch(''); setOpen(true) }} onChange={event => { setSearch(event.target.value); setOpen(true) }}
          onKeyDown={event => { if (event.key === 'Escape') setOpen(false); if (event.key === 'ArrowDown') { event.preventDefault(); setOpen(true); setHighlight(current => Math.max(0, Math.min(options.length - 1, current + 1))) } if (event.key === 'ArrowUp') { event.preventDefault(); setHighlight(current => Math.max(0, current - 1)) } if (event.key === 'Enter' && open && options[highlight]) { event.preventDefault(); choose(options[highlight]) } }} />
        {value && <button type="button" aria-label={`Limpar ${label}`} onClick={() => onChange(null)}>×</button>}
      </div>
    </MaterialField>
    {open && <div className="md-select__popup" id={`${id}-options`} role="listbox" aria-label={`${label} — municípios IBGE`}>
      {loading ? <Loading compact title="Consultando IBGE…" message="" /> : error ? <p role="alert">{error} <button type="button" onClick={() => void lookup.refetch()}>Tentar novamente</button></p> : term.length < 2 ? <p role="status">Digite pelo menos 2 letras para consultar o IBGE.</p> : options.length ? options.map((option, index) => <button type="button" role="option" id={`${id}-${option.ibge_code}`} aria-selected={option.ibge_code === value?.ibge_code} className={index === highlight ? 'md-select__option--focused' : ''} key={option.ibge_code} onMouseEnter={() => setHighlight(index)} onClick={() => choose(option)}><span>{option.name}/{option.state}</span><small>Código IBGE {option.ibge_code}</small></button>) : <p role="status">Nenhum município encontrado no IBGE.</p>}
    </div>}
  </div>
}
