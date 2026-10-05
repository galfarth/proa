import { useSafety } from '../safety/context'
import { useState, type ReactNode } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '../auth/hooks/useAuth'
import { apiRequest } from '../../services/api'
import { OrganizationContext, type OrganizationMembership } from './context'

export function OrganizationProvider({ children }: { children: ReactNode }) {
  const { profile } = useAuth()
  const safety = useSafety()
  const cache = useQueryClient()
  const [selected, setSelected] = useState({ company: '', branch: '' })
  const query = useQuery({ queryKey: ['memberships', profile?.id], enabled: !!profile && profile.profile_type !== 'ADMIN', queryFn: async ({ signal }) => {
    const response = await apiRequest('/me/memberships', { signal })
    return response.json() as Promise<OrganizationMembership[]>
  } })
  const memberships = query.data ?? []
  const companies = Array.from(new Map(memberships.map(m => [m.company_id, { id: m.company_id, name: m.company_name }])).values())
  const activeCompany = companies.find(c => c.id === selected.company) ?? (companies.length === 1 ? companies[0] : null)
  const branches = Array.from(new Map(memberships.filter(m => m.company_id === activeCompany?.id).flatMap(m => m.branches).map(b => [b.id, b])).values())
  const activeBranch = branches.find(b => b.id === selected.branch) ?? (branches.length === 1 ? branches[0] : null)
  function clearPrivateCache() {
    void cache.cancelQueries({ predicate: q => q.queryKey[0] !== 'memberships' })
    cache.removeQueries({ predicate: q => q.queryKey[0] !== 'memberships' })
  }
  function setActiveCompany(id: string) {
    if (!companies.some(c => c.id === id) || id === activeCompany?.id) return
    safety.requestLeave(() => { clearPrivateCache(); setSelected({ company: id, branch: '' }) })
  }
  function setActiveBranch(id: string) {
    if (!branches.some(b => b.id === id) || id === activeBranch?.id) return
    safety.requestLeave(() => { clearPrivateCache(); setSelected({ company: activeCompany?.id ?? '', branch: id }) })
  }
  return <OrganizationContext.Provider value={{ activeCompany, activeBranch, companies, branches, memberships,
    loading: query.isPending && !!profile && profile.profile_type !== 'ADMIN', error: query.error ? 'Não foi possível carregar suas empresas e filiais.' : null,
    setActiveCompany, setActiveBranch, reload: () => { void query.refetch() }, scopeKey: `${profile?.id ?? ''}:${activeCompany?.id ?? ''}:${activeBranch?.id ?? ''}`,
  }}>{children}</OrganizationContext.Provider>
}
