import { createClient } from '@supabase/supabase-js'
import type { Session } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
const storageKey = 'proa.password-recovery'
// Recovery never replaces a logged-in operational session. The PKCE verifier
// alone can cross tabs; recovery session tokens remain in this tab's storage.
const recoveryStorage = {
  getItem(name: string) { return (name.includes('code-verifier') ? localStorage : sessionStorage).getItem(name) },
  setItem(name: string, value: string) { (name.includes('code-verifier') ? localStorage : sessionStorage).setItem(name, value) },
  removeItem(name: string) { (name.includes('code-verifier') ? localStorage : sessionStorage).removeItem(name) },
}
const client = url && key ? createClient(url, key, {
  auth: { storageKey, storage: recoveryStorage, flowType: 'pkce', detectSessionInUrl: false, autoRefreshToken: false, persistSession: true },
}) : null
let verified: Session | null = null
client?.auth.onAuthStateChange((event, session) => {
  if (event === 'PASSWORD_RECOVERY') verified = session
  else if (event === 'SIGNED_OUT' || event === 'SIGNED_IN') verified = null
})

const invalid = 'Código ou link inválido ou expirado. Solicite uma nova recuperação de acesso.'
function configured() {
  if (!client) throw new Error('O serviço de recuperação de acesso não está configurado.')
  return client
}
export function recoveryError(error: unknown): string {
  if (error instanceof Error && [invalid, 'O serviço de recuperação de acesso não está configurado.'].includes(error.message)) return error.message
  if (typeof error === 'object' && error && 'status' in error && error.status === 429) return 'Muitas solicitações. Aguarde antes de tentar novamente.'
  return 'Não foi possível concluir a recuperação. Verifique a conexão e tente novamente.'
}

export async function requestPasswordRecovery(email: string) {
  verified = null
  const { error } = await configured().auth.resetPasswordForEmail(email.trim(), {
    redirectTo: new URL('/reset-password', window.location.origin).href,
  })
  if (error) throw error
}

export async function verifyRecoveryCode(email: string, token: string) {
  verified = null
  const { data, error } = await configured().auth.verifyOtp({ email: email.trim(), token, type: 'recovery' })
  if (error || !data.session || !data.user || data.user.email?.toLowerCase() !== email.trim().toLowerCase()) throw new Error(invalid)
  if (!hasVerifiedRecovery()) throw new Error(invalid)
}

export function hasVerifiedRecovery() {
  return !!verified && !!verified.expires_at && verified.expires_at * 1000 > Date.now()
}

export async function preparePasswordRecovery(): Promise<boolean> {
  const location = new URL(window.location.href)
  const code = location.searchParams.get('code')
  const flowId = location.searchParams.get('sb_flow_id')
  const tokenHash = location.searchParams.get('token_hash')
  const type = location.searchParams.get('type')
  const failed = location.searchParams.has('error') || new URLSearchParams(location.hash.slice(1)).has('error')
  // Strip one-time credentials even on rejection, before any async request.
  if (code || tokenHash || location.hash || failed) history.replaceState(history.state, '', location.pathname)
  if (failed) throw new Error(invalid)
  if (code) {
    verified = null
    const { error } = await configured().auth.exchangeCodeForSession(code, flowId ? { flowId } : undefined)
    if (error || !hasVerifiedRecovery()) throw new Error(invalid)
  } else if (tokenHash) {
    verified = null
    if (type !== 'recovery') throw new Error(invalid)
    const { error } = await configured().auth.verifyOtp({ token_hash: tokenHash, type: 'recovery' })
    if (error || !hasVerifiedRecovery()) throw new Error(invalid)
  }
  return hasVerifiedRecovery()
}

export async function saveRecoveredPassword(password: string) {
  const auth = configured().auth
  const grant = verified
  if (!grant || !hasVerifiedRecovery()) throw new Error(invalid)
  const { data: current, error: sessionError } = await auth.getSession()
  if (sessionError || current.session?.access_token !== grant.access_token) throw new Error(invalid)
  // getUser verifies the token with Auth; storage alone is never sufficient.
  const { data, error } = await auth.getUser()
  if (error || data.user?.id !== grant.user.id) throw new Error(invalid)
  const result = await auth.updateUser({ password })
  if (result.error) throw result.error
  verified = null
  try { await auth.signOut({ scope: 'local' }) }
  catch { /* The password was saved; always discard the local recovery token. */ }
  finally { sessionStorage.removeItem(storageKey) }
}
