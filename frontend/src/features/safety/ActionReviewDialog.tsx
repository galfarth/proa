import { Loading } from '../../components/feedback/Loading'
import { AppIcon } from '../../components/ui/AppIcon'
import { useRef, useState, type ReactNode } from 'react'
import { ConfirmDialog } from '../master-data/ConfirmDialog'
import { Button } from '../../components/ui/Button'
import { errorMessage } from '../quotation/api'
import '../master-data/master-data.css'
import './safety.css'
export function ActionReviewDialog({ title, children, confirmLabel, onConfirm, onClose, destructive = false, confirmDisabled = false }: { title: string; children: ReactNode; confirmLabel: string; onConfirm: () => Promise<void>; onClose: () => void; destructive?: boolean; confirmDisabled?: boolean }) {
  const lock = useRef(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function confirm() {
    if (lock.current) return
    lock.current = true; setBusy(true); setError('')
    try { await onConfirm() } catch (cause) { setError(errorMessage(cause)) }
    finally { lock.current = false; setBusy(false) }
  }
  return <ConfirmDialog busy={busy} onClose={onClose} label={title}><div className="quote-decision-dialog"><span className={`proa-dialog-icon${destructive ? " proa-dialog-icon--danger" : ""}`} aria-hidden="true"><AppIcon name={destructive ? "issues" : "contracts"} /></span><h2>{title}</h2>{children}{busy && <Loading compact title="Processando…" message="Aguarde a confirmação da operação." />}{error && <p role="alert" className="quote-error">{error}</p>}<div className="quote-actions"><Button variant="outline" disabled={busy} onClick={onClose}>{destructive && title === 'Sair sem salvar?' ? 'Continuar editando' : 'Voltar e revisar'}</Button><Button className={destructive ? 'safety-destructive' : undefined} disabled={busy || confirmDisabled} onClick={() => void confirm()}>{busy ? 'Processando…' : confirmLabel}</Button></div></div></ConfirmDialog>
}
