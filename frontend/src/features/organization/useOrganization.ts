import { useContext } from 'react'
import { OrganizationContext } from './context'
export function useOrganization() {
  const context = useContext(OrganizationContext)
  if (!context) throw new Error('OrganizationProvider is required')
  return context
}
