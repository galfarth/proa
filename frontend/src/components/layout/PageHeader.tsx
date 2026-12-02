import type { ReactNode } from 'react'
import { Link, useLocation } from 'react-router'
import { carrierGroups, shipperGroups } from '../../layouts/app/navigation'
// Header, action and button styles live in quotation.css; load them wherever the header renders.
import '../../features/quotation/quotation.css'
export function PageHeader({ title, subtitle, children }: { title: string; subtitle: string; children?: ReactNode }) {
  const { pathname } = useLocation()
  const carrier = pathname.startsWith('/carrier')
  const groups = carrier ? carrierGroups : shipperGroups
  const group = groups.find(g => g.items.some(i => i.to && (pathname === i.to || (i.to !== '/app' && i.to !== '/carrier' && pathname.startsWith(i.to + '/')))))
  return <header className="quote-heading proa-page-header"><div><nav className="proa-breadcrumb" aria-label="Localização"><Link to={carrier ? '/carrier' : pathname.startsWith('/admin') ? '/admin' : '/app'}>PROA</Link><span aria-hidden="true">/</span><span>{group?.label || (pathname.startsWith('/admin') ? 'Administração' : 'Operação')}</span></nav><h1>{title}</h1><p>{subtitle}</p></div><div className="quote-actions">{children}</div></header>
}
