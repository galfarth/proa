import { useEffect, useRef, useState } from 'react'
import { AppIcon } from '../../components/ui/AppIcon'
import type { UserProfile } from '../../features/auth/types'
import { profileRoutes } from '../../features/auth/types'
import { profileLabels } from './navigation'
import { useNavigate } from 'react-router'
import { Button } from '../../components/ui/Button'
import { OrganizationSelector } from '../../features/organization/OrganizationSelector'
import { useOrganization } from '../../features/organization/useOrganization'

type Props = { profile: UserProfile; query: string; onQuery: (query: string) => void; onUnavailable: (label: string) => void; onToggle: () => void; mobileOpen: boolean }
export function Topbar({ profile, query, onQuery, onToggle, mobileOpen }: Props) {
  const navigate = useNavigate()
  const org = useOrganization()
  const [open, setOpen] = useState(false)
  const container = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!open) return
    const close = (event: PointerEvent) => { if (!container.current?.contains(event.target as Node)) setOpen(false) }
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') { setOpen(false); trigger.current?.focus() } }
    document.addEventListener('pointerdown', close)
    document.addEventListener('keydown', escape)
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', escape) }
  }, [open])
  return <header className="app-topbar">
    <button type="button" className="app-icon-button app-mobile-toggle" aria-label="Abrir menu" aria-expanded={mobileOpen} aria-controls="app-navigation" onClick={onToggle}><AppIcon name="dashboard" /></button>
    {profile.profile_type === 'ADMIN' ? <span className="app-topbar__context">Configuração operacional</span> : <OrganizationSelector />}
    <label className="app-search"><AppIcon name="search" /><span className="sr-only">{profile.profile_type === 'ADMIN' ? 'Buscar nos catálogos' : 'Buscar operações'}</span><input value={query} onChange={event => onQuery(event.target.value)} placeholder={profile.profile_type === 'ADMIN' ? 'Buscar unidade, veículo...' : 'Buscar operação, contrato...'} type="search" /></label>
    {profile.profile_type === 'SHIPPER' && org.activeCompany && org.activeBranch && <Button className="app-new-demand" onClick={() => navigate('/app/demands/new')}><AppIcon name="plus" />Nova demanda</Button>}
    <button type="button" className="app-icon-button app-notifications" aria-label="Notificações" onClick={() => navigate(`${profileRoutes[profile.profile_type]}/notifications`)}><AppIcon name="notifications" /></button>
    <div className="app-profile" ref={container}>
      <button ref={trigger} type="button" className="app-profile__trigger" aria-expanded={open} aria-controls="profile-details" onClick={() => setOpen(!open)}><AppIcon name="avatar" size={34} /><span className="app-profile__info"><strong>{profile.display_name}</strong><span>{profileLabels[profile.profile_type]}</span></span><AppIcon name="chevron" /></button>
      {open && <section className="app-profile__details" id="profile-details" aria-label="Usuário autenticado"><strong>{profile.display_name}</strong><p>{profile.email}</p><p>{profileLabels[profile.profile_type]}</p><Button variant="outline" onClick={() => { setOpen(false); navigate(`${profileRoutes[profile.profile_type]}/profile`) }}>Meu perfil</Button></section>}
    </div>
  </header>
}
