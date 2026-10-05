import { createContext, useContext } from 'react'
export type SafetyContextValue = {
  register: (id: string, dirty: boolean) => void
  dirty: () => boolean
  requestLeave: (action: () => void) => void
}
export const SafetyContext = createContext<SafetyContextValue | null>(null)
export function useSafety() {
  const value = useContext(SafetyContext)
  if (!value) throw new Error('SafetyProvider ausente')
  return value
}
