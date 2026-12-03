import { useOrganization } from '../../features/organization/useOrganization'
import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router'
import { AppIcon } from '../../components/ui/AppIcon'
import type { UserProfile } from '../../features/auth/types'
import { adminNavigation, carrierGroups, shipperGroups, profileLabels, type NavigationItem } from './navigation'
import { LogoutButton } from './LogoutButton'
type Props = { profile: UserProfile; role: UserProfile['profile_type']; collapsed: boolean; onToggle: () => void; onUnavailable: (label: string) => void; onNavigate: () => void }
export function Sidebar({ profile, role, collapsed, onToggle, onUnavailable, onNavigate }: Props) {
  const { pathname } = useLocation()
  const home = role === 'ADMIN' ? '/admin' : role === 'CARRIER' ? '/carrier' : '/app'
  const org = useOrganization()
  const [flyout, setFlyout] = useState<{ id: string; top: number } | null>(null)
  const popover = useRef<HTMLDivElement>(null)
  const opener = useRef<HTMLElement | null>(null)
  useEffect(() => {
    if (!flyout) return
    popover.current?.querySelector<HTMLAnchorElement>('a')?.focus()
    const close = (event: PointerEvent) => { if (!popover.current?.contains(event.target as Node) && !opener.current?.contains(event.target as Node)) setFlyout(null) }
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') { setFlyout(null); opener.current?.focus() } }
    document.addEventListener('pointerdown', close); document.addEventListener('keydown', escape)
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', escape) }
  }, [flyout])
  const groups = (role === 'CARRIER' ? carrierGroups : shipperGroups).map(g => ({ ...g, items: g.items.filter(i => i.to) })).filter(g => g.items.length)
  const flyoutGroup = collapsed && flyout ? groups.find(g => g.id === flyout.id) : undefined
  const [toggles, setToggles] = useState<Record<string, { open: boolean; path: string }>>({})
  const active = (item: NavigationItem) => item.to && (pathname === item.to || (item.to !== '/app' && item.to !== '/carrier' && pathname.startsWith(item.to + '/')))
  const itemNode = (item: NavigationItem) => {
    const content = <><AppIcon name={item.icon} /><span className="app-nav-label">{item.label}</span></>
    if(item.to === '/admin') {
      const current = ['/admin','/admin/vehicle-types','/admin/vehicle-implements'].includes(pathname)
      return <Link key={item.label} to={item.to} onClick={onNavigate} aria-current={current?'page':undefined} className={`app-nav-item${current?' app-nav-item--active':''}`} title={item.label}>{content}</Link>
    }
    return item.to ? <NavLink key={item.label} to={item.to} onClick={() => { setFlyout(null); onNavigate() }} end={item.to === '/app' || item.to === '/carrier' || item.to === '/admin'} className={({ isActive }) => `app-nav-item${isActive ? ' app-nav-item--active' : ''}`} title={item.label}>{content}</NavLink>
      : <button key={item.label} type="button" className="app-nav-item" aria-label={item.label} title={`${item.label} — em breve`} onClick={() => onUnavailable(item.label)}>{content}</button>
  }
  return <aside className="app-sidebar" aria-label={`Menu ${profileLabels[role]}`}>
    <div className="app-sidebar__header"><Link to={home} className="app-home-link" aria-label="PROA — página inicial" title="Voltar à página inicial" onClick={event => { onNavigate(); if (pathname === home) { event.preventDefault(); window.location.reload() } }}>{role === 'ADMIN' ? <span className="app-admin-brand"><span className="app-admin-mark" aria-hidden="true">P</span><span className="app-wordmark">PROA<small>Administração</small></span></span> : <span className="app-wordmark">PROA</span>}</Link><button type="button" className="app-icon-button" aria-label={collapsed ? 'Expandir menu' : 'Recolher menu'} aria-expanded={!collapsed} aria-controls="app-navigation" onClick={() => { setFlyout(null); onToggle() }}><AppIcon name={collapsed ? 'dashboard' : 'close'} /></button></div>
    {role !== 'ADMIN' && <div className="app-sidebar__context"><span>AMBIENTE</span><strong>{profileLabels[role]}</strong></div>}
    {role === 'SHIPPER' && org.activeCompany && org.activeBranch && <Link className="app-sidebar-cta" to="/app/demands/new" title="Nova demanda" onClick={onNavigate}><AppIcon name="plus" size={18} /><span>Nova demanda</span></Link>}
    <nav id="app-navigation" className="app-navigation" aria-label="Navegação principal">{role === 'ADMIN' ? adminNavigation.filter(i => i.to).map(itemNode) : groups.map(group => {
      if (role === 'CARRIER' && group.id === 'company') return itemNode(group.items[0])
      const current = group.items.some(active)
      const toggle = toggles[group.id]
      const expanded = toggle && toggle.path === pathname ? toggle.open : current || toggle?.open || group.id === 'operation' || group.id === 'financial'
      return <div className="app-nav-group" key={group.id}><button type="button" className={`app-nav-group__trigger${current ? ' app-nav-group__trigger--current' : ''}`} aria-expanded={collapsed ? flyout?.id === group.id : expanded} aria-controls={collapsed ? `nav-${group.id}-popover` : `nav-${group.id}`} title={group.label} onClick={event => {
        if (collapsed && window.innerWidth > 1100) { opener.current = event.currentTarget; const top = Math.min(event.currentTarget.getBoundingClientRect().top, window.innerHeight - 340); setFlyout(f => f?.id === group.id ? null : { id: group.id, top }); return }
        if (window.innerWidth <= 1100 && !event.currentTarget.closest('.app-shell--mobile-open')) onToggle()
        setToggles(s => ({ ...s, [group.id]: { open: collapsed || !expanded, path: pathname } }))
      }}><AppIcon name={group.icon} /><span className="app-nav-label">{group.label}</span><span className="app-group-chevron"><AppIcon name="chevron" size={16} /></span></button><div id={`nav-${group.id}`} hidden={collapsed || !expanded}>{group.items.map(itemNode)}</div></div>
    })}</nav>
    {flyoutGroup && <div ref={popover} id={`nav-${flyoutGroup.id}-popover`} className="proa-nav-popover" role="region" aria-label={flyoutGroup.label} style={{ top: Math.max(16, flyout!.top) }}><h2>{flyoutGroup.label}</h2>{flyoutGroup.items.map(itemNode)}</div>}
    <div className="app-sidebar__footer">{role !== 'ADMIN' && <><AppIcon name="avatar" size={36} /><div className="app-sidebar__user"><strong title={profile.display_name}>{profile.display_name}</strong><span className="app-sidebar__company" title={org.activeCompany?.name}>{org.activeCompany?.name || profileLabels[role]}</span></div></>}<LogoutButton showLabel={role === 'ADMIN'} /></div>
  </aside>
}
