import { useBlocker } from 'react-router'
import { useSafety } from './context'
import { ActionReviewDialog } from './ActionReviewDialog'
export function NavigationGuard() {
  const safety = useSafety()
  const blocker = useBlocker(() => safety.dirty())
  return blocker.state === 'blocked' ? <ActionReviewDialog title="Sair sem salvar?" confirmLabel="Sair sem salvar" destructive onClose={() => blocker.reset()} onConfirm={async () => blocker.proceed()}><p>Existem alterações que ainda não foram salvas. Se você sair agora, elas serão perdidas.</p></ActionReviewDialog> : null
}
