import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { integer, routeName } from './format'
import type { HistoryRouteOption } from './types'

type Route = Pick<HistoryRouteOption, 'route_id' | 'origin_city' | 'origin_state' | 'destination_city' | 'destination_state' | 'covered'>

const normalize = (value: string) => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('pt-BR')

/**
 * Searchable route combobox. Without a search it lists the routes with an estimate;
 * typing searches every route in the survey.
 */
export function RoutePicker({ routes, value, onChange }: { routes: Route[]; value: string; onChange: (routeId: string) => void }) {
  const id = useId()
  const root = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [showAll, setShowAll] = useState(false)
  const [highlight, setHighlight] = useState(0)
  const selected = routes.find(route => route.route_id === value)
  const covered = useMemo(() => routes.filter(route => route.covered), [routes])
  const term = normalize(search.trim())
  const options = useMemo(() => {
    const pool = term || showAll || !covered.length ? routes : covered
    const found = term ? pool.filter(route => normalize(routeName(route)).includes(term)) : pool
    return [...found].sort((a, b) => Number(b.covered) - Number(a.covered))
  }, [routes, covered, term, showAll])
  const mixed = options.some(route => !route.covered)

  useEffect(() => {
    function close(event: MouseEvent) {
      if (root.current?.contains(event.target as Node)) return
      setOpen(false)
      setSearch('')
    }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [])

  function dismiss() { setOpen(false); setSearch('') }
  function show() {
    setOpen(true)
    setHighlight(Math.max(0, options.findIndex(route => route.route_id === value)))
  }
  function choose(route: Route) {
    onChange(route.route_id)
    dismiss()
    input.current?.focus()
  }
  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Escape') { event.preventDefault(); dismiss() }
    else if (event.key === 'ArrowDown') { event.preventDefault(); if (!open) show(); else setHighlight(index => Math.min(options.length - 1, index + 1)) }
    else if (event.key === 'ArrowUp') { event.preventDefault(); setHighlight(index => Math.max(0, index - 1)) }
    else if (event.key === 'Enter' && open && options[highlight]) { event.preventDefault(); choose(options[highlight]) }
    else if (event.key === 'Tab') dismiss()
  }
  const optionId = (route: Route) => `${id}-${route.route_id.replace(/\W/g, '_')}`

  return <div ref={root} className="route-picker">
    <label htmlFor={`${id}-input`} className="route-picker__label">Rota</label>
    <input
      ref={input}
      id={`${id}-input`}
      className="route-picker__input"
      role="combobox"
      aria-expanded={open}
      aria-controls={`${id}-list`}
      aria-autocomplete="list"
      aria-activedescendant={open && options[highlight] ? optionId(options[highlight]) : undefined}
      autoComplete="off"
      placeholder="Digite uma cidade ou UF"
      value={open ? search : selected ? routeName(selected) : ''}
      onFocus={show}
      onClick={show}
      onChange={event => { setSearch(event.target.value); setOpen(true); setHighlight(0) }}
      onKeyDown={onKeyDown}
    />
    {open && <div className="route-picker__popup">
      <ul id={`${id}-list`} role="listbox" aria-label="Rotas">
        {options.map((route, index) => <li
          key={route.route_id}
          id={optionId(route)}
          role="option"
          aria-selected={route.route_id === value}
          className={index === highlight ? 'is-active' : undefined}
          onMouseEnter={() => setHighlight(index)}
          onMouseDown={event => event.preventDefault()}
          onClick={() => choose(route)}
        >
          <span>{routeName(route)}</span>
          {mixed && route.covered && <small>Com estimativa</small>}
        </li>)}
      </ul>
      {!options.length && <p role="status">Nenhuma rota encontrada.</p>}
      {!term && covered.length > 0 && covered.length < routes.length && <button type="button" className="route-picker__toggle" onMouseDown={event => event.preventDefault()} onClick={() => { setShowAll(all => !all); setHighlight(0) }}>
        {showAll ? `Mostrar só as rotas com estimativa (${integer(covered.length)})` : `Mostrar todas as rotas (${integer(routes.length)})`}
      </button>}
    </div>}
  </div>
}
