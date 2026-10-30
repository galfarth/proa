export type Prospect = {
  carrier_company_id: string; carrier_name: string; legal_name?: string; tax_id?: string | null
  city?: string; state?: string; rntrc?: string | null; vehicle_types?: string[]
  routes: string[]; proposal_count: number; contract_count: number
  historical_capacity: string | null; declared_capacity?: string | null
  coverage_states?: string[]; coverage_is_test?: boolean
  explanation: string; availability_note: string
  evidence?: { kind: string; label: string; detail: string }[]
  limitations?: string[]; unconfirmed_criteria?: string[]; geographic_match?: string
  can_invite?: boolean; invitation_block_reason?: string
}
export type ProspectPage = {
  items: Prospect[]; total: number; page?: number; page_size?: number
  summary?: { with_history: number; with_coverage: number; with_declared_capacity: number }
}
