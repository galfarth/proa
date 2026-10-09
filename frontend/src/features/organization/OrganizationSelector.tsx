import { Loading } from '../../components/feedback/Loading'
import { useOrganization } from './useOrganization'
export function OrganizationSelector() {
  const org = useOrganization()
  if (org.loading) return <Loading compact title="Carregando empresas…" message="" />
  if (org.error) return <div className="app-organization-message" role="alert">{org.error}<button type="button" onClick={org.reload}>Tentar novamente</button></div>
  if (!org.companies.length) return <p className="app-organization-message">Sem vínculo empresarial ativo</p>
  return <div className="app-organization">
    <label>Empresa{org.companies.length > 1 ? <select aria-label="Empresa ativa" value={org.activeCompany?.id ?? ''} onChange={e => org.setActiveCompany(e.target.value)}><option value="" disabled>Selecione a empresa</option>{org.companies.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select> : <strong title={org.activeCompany?.name}>{org.activeCompany?.name}</strong>}</label>
    <label>Filial{org.branches.length > 1 ? <select aria-label="Filial ativa" value={org.activeBranch?.id ?? ''} onChange={e => org.setActiveBranch(e.target.value)}><option value="" disabled>Selecione a filial</option>{org.branches.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}</select> : <strong title={org.activeBranch?.name}>{org.activeBranch?.name ?? 'Selecione a empresa'}</strong>}</label>
  </div>
}
