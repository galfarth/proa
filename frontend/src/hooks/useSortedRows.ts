import { useState } from 'react'

type Value = string | number | null | undefined

function compare(a: Value, b: Value) {
  if (typeof a === 'string' && typeof b === 'string') return a.localeCompare(b, 'pt-BR', { numeric: true })
  return Number(a) - Number(b)
}

/**
 * Column sorting for tables that already hold all their rows; empty values stay
 * last. Paginated lists must ask the API instead, or only the visible page
 * would be sorted.
 */
export function useSortedRows<T>(rows: readonly T[], columns: Record<string, (row: T) => Value>) {
  const [sort, onSort] = useState('')
  const value = columns[sort.replace(/^-/, '')]
  const direction = sort.startsWith('-') ? -1 : 1
  const sorted = [...rows]
  if (value) sorted.sort((first, second) => {
    const a = value(first), b = value(second)
    const emptyA = a == null || a === '', emptyB = b == null || b === ''
    return emptyA || emptyB ? Number(emptyA) - Number(emptyB) : compare(a, b) * direction
  })
  return { rows: sorted, sort, onSort }
}
