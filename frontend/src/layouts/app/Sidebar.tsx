import { NavLink } from 'react-router'
import { AppIcon } from '../../components/ui/AppIcon'
import type { UserProfile } from '../../features/auth/types'
import { navigation, profileLabels } from './navigation'
import type { DashboardRole } from './navigation'
import { LogoutButton } from './LogoutButton'

type Props = { profile: UserProfile; role: DashboardRole; collapsed: boolean; onToggle: () => void; onUnavailable: (label: string) => void; onNavigate: () => void }
export function Sidebar({ profile, role, collapsed, onToggle, onUnavailable, onNavigate }: Props) {
  return <aside className="app-sidebar" aria-label={`Menu ${profileLabels[role]}`}>
    <div className="app-sidebar__header"><span className="app-wordmark">PROA</span><button type="button" className="app-icon-button" aria-label={collapsed ? 'Expandir menu' : 'Recolher menu'} aria-expanded={!collapsed} aria-controls="app-navigation" onClick={onToggle}><AppIcon name={collapsed ? 'dashboard' : 'close'} /></button></div>
    <div className="app-sidebar__context"><span>AMBIENTE</span><strong>{profileLabels[role]}</strong></div>
    <nav id="app-navigation" className="app-navigation" aria-label="Navegação principal">{navigation[role].map(item => {
      const content = <><AppIcon name={item.icon} /><span className="app-nav-label">{item.label}</span>{item.alert && <span className="app-nav-alert"><AppIcon name="alert" size={8} /></span>}</>
      return item.to
        ? <NavLink key={item.label} to={item.to} onClick={onNavigate} end className="app-nav-item app-nav-item--active" title={item.label}>{content}</NavLink>
        : <button key={item.label} type="button" className="app-nav-item" aria-label={item.label} title={`${item.label} — em breve`} onClick={() => onUnavailable(item.label)}>{content}</button>
    })}</nav>
    <div className="app-sidebar__footer"><AppIcon name="avatar" size={36} /><div className="app-sidebar__user"><strong title={profile.display_name}>{profile.display_name}</strong><span>{profileLabels[role]}</span></div><LogoutButton /></div>
  </aside>
}
