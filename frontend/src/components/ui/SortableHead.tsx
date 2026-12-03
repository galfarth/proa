import type { ReactNode } from 'react'
import './SortableHead.css'

/** Column key and title; an empty key (actions, selection) is not sortable. */
export type SortColumn = readonly [key: string, label: ReactNode]

/** "" → "key" (ascending) → "-key" (descending) → "" (usual order). */
function nextSort(key: string, sort: string) {
  return sort === key ? `-${key}` : sort === `-${key}` ? '' : key
}

/** Table header whose titles sort the rows when clicked. */
export function SortableHead({ columns, sort, onSort }: { columns: readonly SortColumn[]; sort: string; onSort: (sort: string) => void }) {
  return <thead><tr>{columns.map(([key, label], index) => {
    if (!key) return <th key={index} scope="col">{label}</th>
    const direction = sort === key ? 'ascending' : sort === `-${key}` ? 'descending' : 'none'
    return <th key={key} scope="col" aria-sort={direction}>
      <button type="button" className="sort-button" data-direction={direction} title="Ordenar por esta coluna" onClick={() => onSort(nextSort(key, sort))}>
        {label}
        <svg viewBox="0 0 10 14" width="8" height="11" aria-hidden="true"><path className="sort-button__up" d="M5 1 9 6H1z" /><path className="sort-button__down" d="M5 13 1 8h8z" /></svg>
      </button>
    </th>
  })}</tr></thead>
}
