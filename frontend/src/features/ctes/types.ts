export type Cte = { id: string; contract_id: string; contract_number: string; carrier_name: string; company_name: string; access_key: string | null; number: string; series: string; issue_date: string; origin: string; destination: string; freight_value: string; volume: string; unit: string; status: string; validation_status: string; has_divergence: boolean; document_source?: CteSource; expected_value?: string | null }
export type CteSource = 'XML' | 'PROA_GENERATED' | 'DEMONSTRATION' | 'MANUAL'
export const sourceNotes: Record<CteSource, string> = {
  XML: 'Importado do XML fiscal da transportadora.',
  PROA_GENERATED: 'CT-e operacional gerado pelo PROA na ativação do contrato, com rota, volume e frete contratados. Documento não fiscal: um XML fiscal importado depois o substitui enquanto não estiver faturado.',
  DEMONSTRATION: 'Registro de demonstração. Sem validação fiscal pela SEFAZ.',
  MANUAL: 'Registro manual. Sem validação fiscal pela SEFAZ.',
}
export const validationLabels: Record<string, string> = { PENDING: 'Pendente', VALID: 'Conferido', DIVERGENT: 'Divergente' }
export type CteDetailData = Cte & {
  contract_status: string
  contract_terms: Partial<Record<'product' | 'packaging' | 'vehicle_type' | 'pricing_basis' | 'price_per_ton' | 'payment_terms', string>>
  contracted_volume: string | null
  contracted_freight: string | null
  /** Freight the contract defines for this CT-e, by the same rule the audit uses. */
  expected_value?: string | null
  documented_volume: string
  invoice: { id: string; invoice_number: string; status: string; due_date: string } | null
  /** Set when PROA split the contract into one CT-e per vehicle. */
  vehicle?: { index: number; count: number; capacity_t: string; capacity_source: string } | null
}
