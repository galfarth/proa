import type { AppIconName } from '../../components/ui/AppIcon'
import type { ProfileType } from '../../features/auth/types'
export const profileLabels: Record<ProfileType, string> = { SHIPPER: 'Embarcador', CARRIER: 'Transportadora', ADMIN: 'Administrador' }
export type DashboardRole = 'SHIPPER' | 'CARRIER'
export type NavigationItem = { label: string; icon: AppIconName; alert?: boolean; to?: string }
export type NavigationGroup = { id: string; label: string; icon: AppIconName; items: NavigationItem[] }
export const adminNavigation: NavigationItem[] = [
  { label: 'Usuários', icon: 'admin-users', to: '/admin/users' },
  { label: 'Perfis e permissões', icon: 'admin-permissions', to: '/admin/permissions' },
  { label: 'Empresas e filiais', icon: 'company', to: '/admin/companies' },
  { label: 'Config. operacional', icon: 'admin-settings', to: '/admin' },
  { label: 'Integrações', icon: 'admin-integrations', to: '/admin/integrations' },
  { label: 'Logs', icon: 'admin-logs', to: '/admin/logs' },
  { label: 'Ajuda', icon: 'admin-help', to: '/admin/help' },
]
export const shipperGroups: NavigationGroup[] = [
  { id: 'overview', label: 'Visão geral', icon: 'dashboard', items: [
    { label: 'Dashboard', icon: 'dashboard', to: '/app' },
  ] },
  { id: 'operation', label: 'Operação', icon: 'demands', items: [
    { label: 'Demandas e Bids', icon: 'demands', to: '/app/demands' },
    { label: 'Contratos', icon: 'contracts', to: '/app/contracts' }, { label: 'CT-es', icon: 'ctes', to: '/app/ctes' },
  ] },
  { id: 'financial', label: 'Financeiro', icon: 'invoices', items: [
    { label: 'Faturas', icon: 'invoices', to: '/app/invoices' },
    { label: 'Auditorias', icon: 'audits', to: '/app/audits' }, { label: 'Pendências', icon: 'issues', to: '/app/issues' },
  ] },
  { id: 'master-data', label: 'Cadastros', icon: 'company', items: [
    { label: 'Clientes e fornecedores', icon: 'registry-partners', to: '/app/master-data/partners' }, { label: 'Armazéns', icon: 'registry-warehouses', to: '/app/master-data/warehouses' },
    { label: 'Locais', icon: 'registry-locations', to: '/app/master-data/locations' }, { label: 'Produtos', icon: 'demands', to: '/app/master-data/products' },
    { label: 'Embalagens', icon: 'registry-packagings', to: '/app/master-data/packagings' }, { label: 'Unidades', icon: 'registry-units', to: '/app/master-data/units' },
    { label: 'Tipos de veículo', icon: 'registry-vehicles', to: '/app/master-data/vehicle-types' }, { label: 'Rotas', icon: 'opportunities', to: '/app/master-data/routes' },
    { label: 'Transportadoras', icon: 'carriers', to: '/app/master-data/carriers' },
  ] },
  { id: 'intelligence', label: 'Inteligência', icon: 'intelligence', items: [
    { label: 'Análise preditiva', icon: 'intelligence', to: '/app/intelligence/predictions' }, { label: 'Piso Mínimo ANTT', icon: 'documents', to: '/app/intelligence/antt' },
    { label: 'Prospecção de transportadoras', icon: 'carriers', to: '/app/intelligence/prospecting' }, { label: 'Chatbot PROA', icon: 'chatbot', to: '/app/chat' },
  ] },
  { id: 'administration', label: 'Administração', icon: 'company', items: [
    { label: 'Empresas e filiais', icon: 'company' }, { label: 'Usuários', icon: 'avatar' }, { label: 'Perfis e permissões', icon: 'audits' },
    { label: 'Configuração operacional', icon: 'documents' }, { label: 'Integrações', icon: 'documents' }, { label: 'Logs', icon: 'documents' },
  ] },
]
export const carrierNavigation: NavigationItem[] = [
  { label: 'Dashboard', icon: 'dashboard', to: '/carrier' }, { label: 'Oportunidades', icon: 'opportunities', to: '/carrier/opportunities' },
  { label: 'Minhas propostas', icon: 'proposals', to: '/carrier/proposals' }, { label: 'Contratos', icon: 'contracts', to: '/carrier/contracts' },
  { label: 'Documentos', icon: 'documents', to: '/carrier/documents' }, { label: 'Faturamento', icon: 'invoices', to: '/carrier/invoices' }, { label: 'Pendências', icon: 'issues', to: '/carrier/issues' }, { label: 'Empresa', icon: 'company', to: '/carrier/company' },
]

export const carrierGroups: NavigationGroup[] = [
  { id: 'overview', label: 'Visão geral', icon: 'dashboard', items: carrierNavigation.slice(0, 1) },
  { id: 'commercial', label: 'Comercial', icon: 'opportunities', items: carrierNavigation.slice(1, 3) },
  { id: 'operation', label: 'Operação', icon: 'contracts', items: carrierNavigation.slice(3, 5) },
  { id: 'financial', label: 'Financeiro', icon: 'invoices', items: carrierNavigation.slice(5, 7) },
  { id: 'company', label: 'Empresa', icon: 'company', items: carrierNavigation.slice(7) },
]
