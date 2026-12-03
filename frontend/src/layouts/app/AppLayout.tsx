import { ChatLauncher } from '../../features/intelligence/ChatLauncher'
import { useOrganization } from '../../features/organization/useOrganization'
import { NavigationGuard } from '../../features/safety/NavigationGuard'
import { useEffect, useRef, useState } from 'react'
import { Outlet } from 'react-router'
import { useAuth } from '../../features/auth/hooks/useAuth'
import { RefreshIndicator } from '../../components/feedback/RefreshIndicator'
import { AppIcon } from '../../components/ui/AppIcon'
import { Sidebar } from './Sidebar'
import { Topbar } from './Topbar'
import './AppLayout.css'
import './AdminLayout.css'

export type AppLayoutContext = { query: string; notifyUnavailable: (label: string) => void }
export function AppLayout() {
  const organization = useOrganization()
  const { profile, error } = useAuth()
  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [notice, setNotice] = useState('')
  const shell = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!mobileOpen) return
    const root = shell.current
    const first = root?.querySelector<HTMLElement>('.app-sidebar button')
    const previous = document.activeElement as HTMLElement | null
    first?.focus()
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMobileOpen(false)
      if (event.key !== 'Tab') return
      const items = Array.from(root?.querySelectorAll<HTMLElement>('.app-sidebar button:not(:disabled), .app-sidebar a') ?? [])
      if (event.shiftKey && document.activeElement === items[0]) { event.preventDefault(); items.at(-1)?.focus() }
      else if (!event.shiftKey && document.activeElement === items.at(-1)) { event.preventDefault(); items[0]?.focus() }
    }
    const resize = () => { if (window.innerWidth > 1100) setMobileOpen(false) }
    document.addEventListener('keydown', onKey)
    window.addEventListener('resize', resize)
    return () => { document.removeEventListener('keydown', onKey); window.removeEventListener('resize', resize); previous?.focus() }
  }, [mobileOpen])
  if (!profile) return null
  const notifyUnavailable = (label: string) => { setNotice(`${label}: disponível em uma próxima etapa. Nenhuma operação foi realizada.`); setMobileOpen(false) }
  return <div ref={shell} className={`app-shell${profile.profile_type === 'ADMIN' ? ' app-shell--admin' : ''}${collapsed ? ' app-shell--collapsed' : ''}${mobileOpen ? ' app-shell--mobile-open' : ''}`}>
    <NavigationGuard /><a className="app-skip" href="#app-main">Pular para o conteúdo</a>
    <Sidebar profile={profile} role={profile.profile_type} collapsed={collapsed && !mobileOpen} onToggle={() => window.innerWidth <= 1100 ? setMobileOpen(!mobileOpen) : setCollapsed(!collapsed)} onUnavailable={notifyUnavailable} onNavigate={() => setMobileOpen(false)} />
    {mobileOpen && <button type="button" tabIndex={-1} className="app-sidebar-backdrop" aria-label="Fechar menu" onClick={() => setMobileOpen(false)} />}
    <div className="app-workspace" inert={mobileOpen || undefined}>
      <Topbar profile={profile} query={query} onQuery={setQuery} onUnavailable={notifyUnavailable} onToggle={() => setMobileOpen(!mobileOpen)} mobileOpen={mobileOpen} />
      <RefreshIndicator />
      <main id="app-main" tabIndex={-1}><Outlet key={organization.scopeKey} context={{ query, notifyUnavailable } satisfies AppLayoutContext} /></main>
      <ChatLauncher key={organization.scopeKey} />
    </div>
    {(notice || error) && <div className="app-notice" role={error ? 'alert' : 'status'}><p>{error || notice}</p><button className="app-icon-button" aria-label="Fechar aviso" onClick={() => setNotice('')}><AppIcon name="close" /></button></div>}
  </div>
}
