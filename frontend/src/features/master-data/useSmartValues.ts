import { useCallback, useState } from 'react'
import type { MasterDataPayload } from './types'

/** A manual edit, including clearing a field, always takes precedence. */
export function useSmartValues(initial: () => MasterDataPayload) {
  const [form, update] = useState(() => ({ values: initial(), manual: new Set<string>(), automatic: {} as Record<string, string> }))
  const set = useCallback((field: string, value: string | number | null | string[]) => update(f => {
    const automatic = { ...f.automatic }; delete automatic[field]
    return { values: { ...f.values, [field]: value }, manual: new Set([...f.manual, field]), automatic }
  }), [])
  const applyAuto = useCallback((suggestions: MasterDataPayload, source: string) => update(f => {
    const values = { ...f.values }; const automatic = { ...f.automatic }
    for (const [field, value] of Object.entries(suggestions)) {
      if (value === '' || value === null || f.manual.has(field)) continue
      if (values[field] !== undefined && values[field] !== null && values[field] !== '' && !automatic[field]) continue
      values[field] = value; automatic[field] = source
    }
    return { ...f, values, automatic }
  }), [])
  return { values: form.values, set, applyAuto, automatic: form.automatic }
}
