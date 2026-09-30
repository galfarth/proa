import { useState } from 'react'
import { NavLink, useLocation } from 'react-router'
import { AppIcon } from '../../components/ui/AppIcon'
import type { UserProfile } from '../../features/auth/types'
import { adminNavigation, carrierNavigation, shipperGroups, profileLabels, type NavigationItem } from './navigation'
import { LogoutButton } from './LogoutButton'
type Props = { profile: UserProfile; role: UserProfile['profile_type']; collapsed: boolean; onToggle: () => void; onUnavailable: (label: string) => void; onNavigate: () => void }
export function Sidebar({ profile, role, collapsed, onToggle, onUnavailable, onNavigate }: Props) {
  const { pathname } = useLocation()
  const [toggles, setToggles] = useState<Record<string, { open: boolean; path: string }>>({})
  const active = (item: NavigationItem) => item.to && (pathname === item.to || (item.to !== '/app' && pathname.startsWith(item.to + '/')))
  const itemNode = (item: NavigationItem) => {
    const content = <><AppIcon name={item.icon} /><span className="app-nav-label">{item.label}</span></>
    return item.to ? <NavLink key={item.label} to={item.to} onClick={onNavigate} end={item.to === '/app' || item.to === '/carrier'} className={({ isActive }) => `app-nav-item${isActive ? ' app-nav-item--active' : ''}`} title={item.label}>{content}</NavLink>
      : <button key={item.label} type="button" className="app-nav-item" aria-label={item.label} title={`${item.label} — em breve`} onClick={() => onUnavailable(item.label)}>{content}</button>
  }
  return <aside className="app-sidebar" aria-label={`Menu ${profileLabels[role]}`}>
    <div className="app-sidebar__header">{role === 'ADMIN' ? <div className="app-admin-brand"><span className="app-admin-mark" aria-hidden="true">P</span><span className="app-wordmark">PROA<small>Administração</small></span></div> : <span className="app-wordmark">PROA</span>}<button type="button" className="app-icon-button" aria-label={collapsed ? 'Expandir menu' : 'Recolher menu'} aria-expanded={!collapsed} aria-controls="app-navigation" onClick={onToggle}><AppIcon name={collapsed ? 'dashboard' : 'close'} /></button></div>
    {role !== 'ADMIN' && <div className="app-sidebar__context"><span>AMBIENTE</span><strong>{profileLabels[role]}</strong></div>}
    <nav id="app-navigation" className="app-navigation" aria-label="Navegação principal">{role === 'ADMIN' ? adminNavigation.map(itemNode) : role === 'CARRIER' ? carrierNavigation.map(itemNode) : shipperGroups.map(group => {
      const current = group.items.some(active)
      const toggle = toggles[group.id]
      const expanded = toggle && toggle.path === pathname ? toggle.open : current || toggle?.open || false
      return <div className="app-nav-group" key={group.id}><button type="button" className={`app-nav-group__trigger${current ? ' app-nav-group__trigger--current' : ''}`} aria-expanded={!collapsed && expanded} aria-controls={`nav-${group.id}`} title={group.label} onClick={() => {
        if (collapsed) onToggle()
        setToggles(s => ({ ...s, [group.id]: { open: collapsed || !expanded, path: pathname } }))
      }}><AppIcon name={group.icon} /><span className="app-nav-label">{group.label}</span><span className="app-group-chevron"><AppIcon name="chevron" size={16} /></span></button><div id={`nav-${group.id}`} hidden={collapsed || !expanded}>{group.items.map(itemNode)}</div></div>
    })}</nav>
    <div className="app-sidebar__footer">{role !== 'ADMIN' && <><AppIcon name="avatar" size={36} /><div className="app-sidebar__user"><strong title={profile.display_name}>{profile.display_name}</strong><span>{profileLabels[role]}</span></div></>}<LogoutButton showLabel={role === 'ADMIN'} /></div>
  </aside>
}
