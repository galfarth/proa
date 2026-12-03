import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useMemo } from 'react'
import { useAuth } from '../auth/hooks/useAuth'
import { useOrganization } from '../organization/useOrganization'
import { request } from '../quotation/api'

export type Notification = { kind: string; target_id: string; code: string; party: string | null; amount: string | null; detail: string | null; created_at: string }
type Read = { until: string; keys: string[] }

const NOTHING: Notification[] = []
/** An event that happens again (a new audit, for instance) is a new notification. */
export const keyOf = (item: Notification) => `${item.kind}:${item.code}:${item.created_at}`

function load(key: string): Read {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? 'null') as Partial<Read> | null
    if (typeof saved?.until === 'string' && Array.isArray(saved.keys)) return saved as Read
  } catch { /* nothing readable was stored */ }
  // The first visit starts with the last week, not with a month of history.
  return { until: new Date(Date.now() - 7 * 86_400_000).toISOString(), keys: [] }
}

/**
 * Recent events of the active company and branch, refreshed every 30 seconds.
 * What was read is remembered in this browser, per user and branch.
 */
export function useNotifications() {
  const { profile } = useAuth()
  const { activeCompany, activeBranch } = useOrganization()
  const cache = useQueryClient()
  const company = activeCompany?.id, branch = activeBranch?.id
  const ready = !!profile && profile.profile_type !== 'ADMIN' && !!company && !!branch
  const storageKey = `proa:notifications:v2:${profile?.id}:${branch}`
  const feed = useQuery<Notification[]>({
    queryKey: ['notifications', profile?.id, company, branch], enabled: ready, retry: false, refetchInterval: 30_000, staleTime: 15_000,
    queryFn: ({ signal }) => request<Notification[]>(`/notifications?company_id=${company}&branch_id=${branch}`, undefined, undefined, signal),
  })
  const read = useQuery({ queryKey: ['notifications-read', storageKey], queryFn: () => load(storageKey), initialData: () => load(storageKey), staleTime: Infinity, networkMode: 'always' }).data
  const items = feed.data ?? NOTHING
  const unread = useMemo(() => items.filter(item => new Date(item.created_at) > new Date(read.until) && !read.keys.includes(keyOf(item))), [items, read])
  const save = useCallback((next: Read) => {
    try { localStorage.setItem(storageKey, JSON.stringify(next)) } catch { /* private browsing: kept only in memory */ }
    cache.setQueryData(['notifications-read', storageKey], next)
  }, [cache, storageKey])
  const markRead = useCallback((read_: Notification[]) => {
    const current = cache.getQueryData<Read>(['notifications-read', storageKey]) ?? load(storageKey)
    save({ ...current, keys: [...new Set([...current.keys, ...read_.map(keyOf)])].slice(-200) })
  }, [cache, save, storageKey])
  const markAllRead = () => { if (items[0]) save({ until: items[0].created_at, keys: [] }) }
  return { items, unread, markRead, markAllRead, loading: ready && feed.isPending, error: feed.error, reload: () => { void feed.refetch() }, ready }
}
