import type { Cte } from '../ctes/types'
export type AuditFinding = { rule: string; title: string; responsible: string | null; guidance: string; documents: string[]; amount: string | null }
export type InvoiceAuditSummary = { id: string; code: string; status: string; created_at: string; expected_value: string | null; difference: string | null; findings: AuditFinding[] }
export type Invoice = { id: string; invoice_number: string; carrier_name: string; company_name: string; notes: string; submitted_at: string | null; issue_date: string; due_date: string; total_value: string; ctes_total: string; difference: string; expected_total?: string | null; divergence?: string | null; audit?: InvoiceAuditSummary | null; status: string; cte_count: number; ctes: Cte[] }
export const invoiceStatuses: Record<string, string> = { DRAFT: 'Rascunho', SUBMITTED: 'Enviada', UNDER_AUDIT: 'Em auditoria', APPROVED_FOR_PAYMENT: 'Aprovada para pagamento', DIVERGENT: 'Com divergência', PAID: 'Paga', CANCELLED: 'Cancelada' }
export function invoiceStatusLabel(invoice: Pick<Invoice, 'status' | 'submitted_at'>) {
  return invoice.status === 'DRAFT' && invoice.submitted_at ? 'Em correção' : invoiceStatuses[invoice.status]
}
