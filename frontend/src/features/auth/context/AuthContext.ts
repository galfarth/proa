import { createContext } from 'react'
import type { UserProfile } from '../types'

export type AuthStatus = 'loading' | 'anonymous' | 'authenticated' | 'blocked' | 'error'
export type AuthContextValue = {
  status: AuthStatus
  profile: UserProfile | null
  error: string | null
  signIn: (email: string, password: string, remember: boolean) => Promise<void>
  signOut: () => Promise<void>
  canRetryProfile: boolean
  retryProfile: () => void
}
export const AuthContext = createContext<AuthContextValue | null>(null)
