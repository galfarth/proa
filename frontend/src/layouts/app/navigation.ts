import type { AppIconName } from '../../components/ui/AppIcon'
import type { ProfileType } from '../../features/auth/types'

export const profileLabels: Record<ProfileType, string> = { SHIPPER: 'Embarcador', CARRIER: 'Transportadora', ADMIN: 'Administrador' }
export type DashboardRole = 'SHIPPER' | 'CARRIER'
export type NavigationItem = { label: string; icon: AppIconName; alert?: boolean; to?: string }
export const navigation: Record<DashboardRole, NavigationItem[]> = {
  SHIPPER: [
    { label: 'Visão geral', icon: 'dashboard', to: '/app' },
    { label: 'Demandas e Bids', icon: 'demands' },
    { label: 'Contratos', icon: 'contracts' },
    { label: 'CT-es', icon: 'ctes' },
    { label: 'Faturas', icon: 'invoices' },
    { label: 'Auditorias', icon: 'audits', alert: true },
    { label: 'Pendências', icon: 'issues', alert: true },
    { label: 'Transportadoras', icon: 'carriers' },
    { label: 'Inteligência', icon: 'intelligence' },
    { label: 'Chatbot PROA', icon: 'chatbot' },
  ],
  CARRIER: [
    { label: 'Visão geral', icon: 'dashboard', to: '/carrier' },
    { label: 'Oportunidades', icon: 'opportunities', alert: true },
    { label: 'Minhas propostas', icon: 'proposals' },
    { label: 'Contratos', icon: 'contracts' },
    { label: 'Documentos', icon: 'documents' },
    { label: 'Pendências', icon: 'issues', alert: true },
    { label: 'Empresa', icon: 'company' },
  ],
}
