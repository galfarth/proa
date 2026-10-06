export type AuditStatus = 'PENDING' | 'UNDER_REVIEW' | 'APPROVED' | 'DIVERGENT'
export const auditStatuses: Record<AuditStatus, string> = { PENDING: 'Pendente', UNDER_REVIEW: 'Em análise', APPROVED: 'Aprovada', DIVERGENT: 'Com divergência' }
export const auditRules: Record<string, string> = {
  DOCUMENT_SUM: 'Soma documental da fatura', DUPLICATE: 'Duplicidade de CT-e',
  DOCUMENT_STATUS: 'Situação do documento', BILLING_LINK: 'Vínculo com a fatura',
  CONTRACT: 'Contrato', CARRIER: 'Transportadora', COMPANY: 'Embarcador e filial',
  UNIT: 'Unidade de medida', VOLUME: 'Volume', VALIDITY: 'Vigência contratual', ROUTE: 'Rota', ACCEPTED_PROPOSAL: 'Seleção aceita',
  PRICING_BASIS: 'Base de cálculo', VALUE: 'Valor do frete',
}
export type AuditItem = { classification?: string; title?: string; expected_data?: string; actual_data?: string; difference?: string | null; severity?: string; suggested_responsible_party?: string | null; resolution_guidance?: string; impact?: string; contract_id?: string | null; cte_number?: string | null; calculation_basis?: string; id: string; cte_id: string | null; rule: string; passed: boolean; blocking: boolean; description: string; expected_value: string | null; actual_value: string | null }
export type Audit = { id: string; code: string; invoice_id: string; invoice_number: string; carrier_name: string; status: AuditStatus; charged_value: string; expected_value: string | null; difference: string | null; responsible_name: string; divergence_count: number; cte_count: number; created_at: string; approved_at: string | null; is_latest: boolean; can_approve: boolean; items: AuditItem[] }
export type AuditPage = { items: Audit[]; total: number; page: number; page_size: number; summary: { under_review: number; divergent: number; approved_month: number; unknown_impact: number; financial_impact: string } }
