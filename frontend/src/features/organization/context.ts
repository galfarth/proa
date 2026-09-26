import { createContext } from 'react'
export type OrganizationOption = { id: string; name: string }
export type OrganizationMembership = { id: string; company_id: string; company_name: string; branch_id: string | null; branches: OrganizationOption[] }
export type OrganizationState = {
  activeCompany: OrganizationOption | null; activeBranch: OrganizationOption | null
  companies: OrganizationOption[]; branches: OrganizationOption[]; memberships: OrganizationMembership[]
  loading: boolean; error: string | null; scopeKey: string
  setActiveCompany: (id: string) => void; setActiveBranch: (id: string) => void; reload: () => void
}
export const OrganizationContext = createContext<OrganizationState | null>(null)
