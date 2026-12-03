import type { ReactNode } from 'react'
const tones: Record<string, string> = {
  SELECTED: 'success', AWARDED: 'success', APPROVED: 'success', APPROVED_FOR_PAYMENT: 'success', PAID: 'success', ACTIVE: 'success', COMPLETED: 'success', RESOLVED: 'success', VALID: 'success',
  QUOTATION: 'warning', PENDING: 'warning', PENDING_AUDIT: 'warning', UNDER_REVIEW: 'warning', UNDER_AUDIT: 'warning', IN_PROGRESS: 'warning', HIGH: 'warning', MEDIUM: 'warning',
  DIVERGENT: 'danger', CRITICAL: 'danger', CANCELLED: 'danger', ERROR: 'danger',
  OPEN: 'info', SUBMITTED: 'info', DECISION: 'info',
}
export function Badge({ status, children }: { status: string; children: ReactNode }) {
  return <span className={`quote-badge quote-badge--${status.toLowerCase()} proa-badge proa-badge--${tones[status] || 'neutral'}`}>{children}</span>
}
