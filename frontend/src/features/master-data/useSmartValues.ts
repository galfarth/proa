import { useCallback, useState } from 'react'
import type { MasterDataPayload } from './types'

/** A manual edit, including clearing a field, always takes precedence. */
export function useSmartValues<T extends Record<string, unknown> = MasterDataPayload>(initial: () => T) {
  const [form, update] = useState(() => ({ values: initial(), manual: new Set<string>(), automatic: {} as Record<string, string> }))
  const set = useCallback((field: string, value: unknown) => update(f => {
    const automatic = { ...f.automatic }; delete automatic[field]
    return { values: { ...f.values, [field]: value }, manual: new Set([...f.manual, field]), automatic }
  }), [])
  const applyAuto = useCallback((suggestions: Record<string, unknown>, source: string) => update(f => {
    const values: Record<string, unknown> = { ...f.values }; const automatic = { ...f.automatic }
    for (const [field, value] of Object.entries(suggestions)) {
      if (value === '' || value == null || f.manual.has(field)) continue
      if (values[field] !== undefined && values[field] !== null && values[field] !== '' && !automatic[field]) continue
      values[field] = value; automatic[field] = source
    }
    return { ...f, values: values as T, automatic }
  }), [])
  const clearAuto = useCallback((source: string, fields?: readonly string[]) => update(f => {
    const values: Record<string, unknown> = { ...f.values }; const automatic = { ...f.automatic }
    for (const [field, origin] of Object.entries(automatic)) {
      if (origin === source && !f.manual.has(field) && (!fields || fields.includes(field))) { values[field] = ''; delete automatic[field] }
    }
    return { ...f, values: values as T, automatic }
  }), [])
  const replace = useCallback((values: T) => update({ values, manual: new Set(), automatic: {} }), [])
  return { values: form.values, set, applyAuto, clearAuto, replace, automatic: form.automatic }
}
