import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback } from 'react'
import { useAuth } from '../auth/hooks/useAuth'
import { useOrganization } from '../organization/useOrganization'
import { request } from '../quotation/api'

export type Notification = { kind: string; target_id: string; code: string; party: string | null; amount: string | null; detail: string | null; created_at: string }

function readSeen(key: string) {
  try { return localStorage.getItem(key) ?? '' } catch { return '' }
}

/**
 * Recent events of the active company and branch, refreshed every minute. What
 * was already seen is remembered in this browser, per user and branch.
 */
export function useNotifications() {
  const { profile } = useAuth()
  const { activeCompany, activeBranch } = useOrganization()
  const cache = useQueryClient()
  const company = activeCompany?.id, branch = activeBranch?.id
  const enabled = !!profile && profile.profile_type !== 'ADMIN' && !!company && !!branch
  const storageKey = `proa:notifications:${profile?.id}:${branch}`
  const feed = useQuery<Notification[]>({
    queryKey: ['notifications', profile?.id, company, branch], enabled, retry: false, refetchInterval: 60_000, staleTime: 30_000,
    queryFn: ({ signal }) => request<Notification[]>(`/notifications?company_id=${company}&branch_id=${branch}`, undefined, undefined, signal),
  })
  const seen = useQuery({ queryKey: ['notifications-seen', storageKey], queryFn: () => readSeen(storageKey), initialData: () => readSeen(storageKey), staleTime: Infinity, networkMode: 'always' }).data
  const items = feed.data ?? []
  const latest = items[0]?.created_at ?? ''
  const markSeen = useCallback(() => {
    if (!latest) return
    try { localStorage.setItem(storageKey, latest) } catch { /* private browsing: kept only in memory */ }
    cache.setQueryData(['notifications-seen', storageKey], latest)
  }, [cache, latest, storageKey])
  return { items, seen, unread: items.filter(item => isNew(item, seen)).length, loading: enabled && feed.isPending, error: feed.error, reload: () => { void feed.refetch() }, markSeen, ready: enabled }
}

export function isNew(item: Notification, seen: string) {
  return !seen || new Date(item.created_at) > new Date(seen)
}
