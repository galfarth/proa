import { useCallback, useMemo, useRef, useState, type ReactNode } from 'react'
import { SafetyContext } from './context'
import { ActionReviewDialog } from './ActionReviewDialog'
export function SafetyProvider({ children }: { children: ReactNode }) {
  const forms = useRef(new Set<string>())
  const [pending, setPending] = useState<{ action: () => void } | null>(null)
  const register = useCallback((id: string, dirty: boolean) => {
    if (dirty) forms.current.add(id); else forms.current.delete(id)
  }, [])
  const dirty = useCallback(() => forms.current.size > 0, [])
  const requestLeave = useCallback((action: () => void) => {
    if (forms.current.size) setPending({ action }); else action()
  }, [])
  const value = useMemo(() => ({ register, dirty, requestLeave }), [register, dirty, requestLeave])
  return <SafetyContext.Provider value={value}>{children}{pending && <ActionReviewDialog title="Sair sem salvar?" confirmLabel="Sair sem salvar" destructive onClose={() => setPending(null)} onConfirm={async () => { const action = pending.action; setPending(null); action() }}><p>Existem alterações que ainda não foram salvas. Se você sair agora, elas serão perdidas.</p></ActionReviewDialog>}</SafetyContext.Provider>
}
