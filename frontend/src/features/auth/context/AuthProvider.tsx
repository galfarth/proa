import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { ApiError, apiRequest } from '../../../services/api'
import { rememberSession, supabase } from '../../../services/supabase'
import { AuthContext } from './AuthContext'
import type { AuthStatus } from './AuthContext'
import { isUserProfile } from '../types'
import type { UserProfile } from '../types'

export function AuthProvider({ children }: { children: ReactNode }) {
  const acceptedSession = useRef<string | null>(null)
  const [session, setSession] = useState<Session | null>(null)
  const [status, setStatus] = useState<AuthStatus>(supabase ? 'loading' : 'error')
  const [profile, setProfile] = useState<UserProfile | null>(null)
  const [error, setError] = useState<string | null>(supabase ? null : 'Autenticação não configurada.')

  useEffect(() => {
    if (!supabase) return
    // No awaited Supabase calls inside this callback: avoid the SDK's auth lock.
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, next) => {
      // Supabase can repeat SIGNED_IN when a tab regains focus. An unchanged
      // session must not unmount operational forms or restart profile loading.
      const signature = next ? `${next.user.id}:${next.access_token}` : null
      if (signature && acceptedSession.current === signature) return
      acceptedSession.current = signature
      setSession(next ? { ...next } : null)
      setProfile(null)
      setStatus(next ? 'loading' : 'anonymous')
    })
    return () => subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (!session) return
    const controller = new AbortController()
    const loadProfile = async () => {
      try {
        const response = await apiRequest('/auth/me', { accessToken: session.access_token, signal: controller.signal })
        const data: unknown = await response.json()
        if (!isUserProfile(data) || data.auth_user_id !== session.user.id) throw new ApiError(403)
        if (!controller.signal.aborted) {
          acceptedSession.current = `${session.user.id}:${session.access_token}`
          setProfile(data)
          setError(null)
          setStatus('authenticated')
        }
      } catch (failure) {
        if (controller.signal.aborted) return
        acceptedSession.current = null
        setProfile(null)
        if (failure instanceof ApiError && failure.status === 403) {
          setError('Seu usuário está sem perfil de acesso ou está inativo. Contate o administrador.')
          setStatus('blocked')
        } else if (failure instanceof ApiError && failure.status === 401) {
          setError('Sessão inválida ou expirada. Entre novamente.')
          setStatus('blocked')
        } else {
          setError('Não foi possível consultar seu perfil. Verifique a conexão com a API e tente novamente.')
          setStatus('error')
        }
      }
    }
    void loadProfile()
    return () => controller.abort()
  }, [session])

  const signIn = useCallback(async (email: string, password: string, remember: boolean) => {
    if (!supabase) return
    acceptedSession.current = null
    setSession(null)
    setError(null)
    setProfile(null)
    setStatus('loading')
    try {
      rememberSession(remember)
      const { error: failure } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
      if (failure) {
        setError(failure.status && failure.status >= 500
          ? 'Autenticação temporariamente indisponível. Tente novamente.'
          : 'Não foi possível entrar. Confira e-mail, senha e confirmação do e-mail.')
        setStatus('anonymous')
      }
      // The SDK event triggers /auth/me; no frontend metadata selects a profile.
    } catch {
      setError('Não foi possível conectar ao serviço de autenticação.')
      setStatus('error')
    }
  }, [])

  const signOut = useCallback(async () => {
    if (!supabase) return
    try {
      const { error: failure } = await supabase.auth.signOut({ scope: 'local' })
      if (failure) throw failure
      setSession(null)
      setProfile(null)
      setError(null)
      setStatus('anonymous')
    } catch {
      setError('Não foi possível encerrar a sessão. Tente novamente.')
    }
  }, [])

  const canRetryProfile = status === 'error' && !!session
  const retryProfile = useCallback(() => {
    if (!session || status !== 'error') return
    setError(null)
    setStatus('loading')
    setSession({ ...session })
  }, [session, status])

  const value = useMemo(() => ({ status, profile, error, signIn, signOut, canRetryProfile, retryProfile }), [status, profile, error, signIn, signOut, canRetryProfile, retryProfile])
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
