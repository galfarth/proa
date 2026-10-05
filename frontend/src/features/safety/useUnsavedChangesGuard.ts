import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { useSafety } from './context'
export function useUnsavedChangesGuard(value: unknown) {
  const serialized = JSON.stringify(value)
  const [saved, setSaved] = useState(serialized)
  const bypass = useRef(false)
  const id = useId()
  const safety = useSafety()
  const dirty = serialized !== saved
  useLayoutEffect(() => {
    bypass.current = false
    safety.register(id, dirty)
    return () => safety.register(id, false)
  }, [safety, id, dirty, serialized])
  useEffect(() => {
    if (!dirty) return
    const beforeUnload = (event: BeforeUnloadEvent) => {
      if (bypass.current) return
      event.preventDefault(); event.returnValue = ''
    }
    window.addEventListener('beforeunload', beforeUnload)
    return () => window.removeEventListener('beforeunload', beforeUnload)
  }, [dirty])
  const markSaved = useCallback((next?: unknown) => { bypass.current = true; safety.register(id, false); setSaved(next === undefined ? serialized : JSON.stringify(next)) }, [id, safety, serialized])
  const requestLeave = (action: () => void) => { if (dirty && !bypass.current) safety.requestLeave(action); else action() }
  return { dirty, markSaved, requestLeave }
}
