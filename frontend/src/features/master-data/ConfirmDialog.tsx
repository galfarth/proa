import { useEffect, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
export function ConfirmDialog({ children, onClose, admin = false, busy = false, label = "Confirmar alteração", className = '', role = 'alertdialog' }: { children: ReactNode; onClose: () => void; admin?: boolean; busy?: boolean; label?: string; className?: string; role?: 'dialog' | 'alertdialog' }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { const node = ref.current; const previous = document.activeElement as HTMLElement | null; node?.showModal(); return () => { node?.close(); previous?.focus() } }, [])
  return createPortal(<dialog ref={ref} className={`md-confirm-dialog${admin ? ' app-shell--admin' : ''}${className ? ` ${className}` : ''}`} role={role} aria-label={label} onCancel={event => { event.preventDefault(); if (!busy) onClose() }}>{children}</dialog>, document.body)
}
