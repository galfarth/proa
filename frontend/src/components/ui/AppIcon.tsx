const assets = import.meta.glob<string>('../../assets/dashboard/*.svg', { eager: true, query: '?url', import: 'default' })
export type AppIconName = 'chevron' | 'search' | 'notifications' | 'close' | 'dashboard' | 'demands' | 'contracts' | 'ctes' | 'invoices' | 'audits' | 'issues' | 'carriers' | 'intelligence' | 'chatbot' | 'logout' | 'plus' | 'kpi-neutral' | 'kpi-info' | 'kpi-success' | 'kpi-warning' | 'avatar' | 'alert' | 'opportunities' | 'proposals' | 'documents' | 'company' | 'admin-users' | 'admin-permissions' | 'admin-settings' | 'admin-integrations' | 'admin-logs' | 'admin-help' | 'registry-partners' | 'registry-warehouses' | 'registry-locations' | 'registry-packagings' | 'registry-units' | 'registry-vehicles'

/** Original Figma exports, never re-drawn icons. */
export function AppIcon({ name, size = 24 }: { name: AppIconName; size?: number }) {
  return <img className="app-icon" src={assets[`../../assets/dashboard/${name}.svg`]} alt="" aria-hidden="true" width={size} height={size} style={{ width: size, height: size }} />
}
