import { createClient } from '@supabase/supabase-js'

// Supabase stores session tokens, never raw passwords. Unchecked "remember" uses
// this tab's sessionStorage (including reloads); checked uses localStorage.
const preferenceKey = 'proa.auth.remember'
export function rememberSession(remember: boolean) {
  localStorage.setItem(preferenceKey, String(remember))
}
const storage = {
  getItem(key: string) { return localStorage.getItem(key) ?? sessionStorage.getItem(key) },
  setItem(key: string, value: string) {
    const persistent = localStorage.getItem(preferenceKey) === 'true'
    const target = persistent ? localStorage : sessionStorage
    const other = persistent ? sessionStorage : localStorage
    other.removeItem(key)
    target.setItem(key, value)
  },
  removeItem(key: string) {
    localStorage.removeItem(key)
    sessionStorage.removeItem(key)
  },
}

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
export const supabase = url && key ? createClient(url, key, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storage },
}) : null
