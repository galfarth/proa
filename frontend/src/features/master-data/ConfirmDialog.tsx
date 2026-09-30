import { useEffect, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
export function ConfirmDialog({ children, onClose, admin = false, busy = false }: { children: ReactNode; onClose: () => void; admin?: boolean; busy?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { const node = ref.current; const previous = document.activeElement as HTMLElement | null; node?.showModal(); return () => { node?.close(); previous?.focus() } }, [])
  return createPortal(<dialog ref={ref} className={`md-confirm-dialog${admin ? ' app-shell--admin' : ''}`} role="alertdialog" aria-label="Confirmar alteração" onCancel={event => { if (busy) event.preventDefault(); else onClose() }}>{children}</dialog>, document.body)
}
