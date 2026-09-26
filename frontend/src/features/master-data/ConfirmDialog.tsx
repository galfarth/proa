import { useEffect, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
export function ConfirmDialog({ children, onClose }: { children: ReactNode; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { const node = ref.current; const previous = document.activeElement as HTMLElement | null; node?.showModal(); return () => { node?.close(); previous?.focus() } }, [])
  return createPortal(<dialog ref={ref} className="md-confirm-dialog" role="alertdialog" aria-label="Confirmar alteração" onCancel={onClose}>{children}</dialog>, document.body)
}
