import { useQuery } from '@tanstack/react-query'
import { listCatalog } from '../api'
import { SearchableSelect } from '../SearchableSelect'
import type { FieldsProps } from './fields'

export function ProductFields({ values, set, companyId }: FieldsProps) {
  const packages = useQuery({
    queryKey: ['product-packagings', companyId],
    enabled: !!companyId,
    queryFn: ({ signal }) => listCatalog('packagings', { company_id: companyId, active: true, page_size: 100 }, signal),
  })
  const compatible = Array.isArray(values.compatible_packaging_ids) ? values.compatible_packaging_ids : []
  function toggle(id: string, checked: boolean) {
    set('compatible_packaging_ids', checked ? [...compatible, id] : compatible.filter(item => item !== id))
  }
  return <>
    <SearchableSelect resource="units" label="Unidade sugerida" value={String(values.default_unit_id ?? '')} onChange={record => set('default_unit_id', record?.id ?? null)} />
    <SearchableSelect resource="packagings" companyId={companyId} label="Embalagem sugerida" value={String(values.default_packaging_id ?? '')} onChange={record => set('default_packaging_id', record?.id ?? null)} />
    <fieldset className="md-compatibility"><legend>Embalagens compatíveis</legend>
      {packages.isPending ? <p>Carregando embalagens…</p> : packages.data?.items.map(item => <label key={item.id}><input type="checkbox" checked={compatible.includes(item.id)} onChange={event => toggle(item.id, event.target.checked)} /> {item.name}</label>)}
      {!packages.isPending && !packages.data?.items.length && <p>Cadastre uma embalagem antes de configurar compatibilidades.</p>}
    </fieldset>
    <p className="md-caption">A demanda mostrará somente as embalagens marcadas como compatíveis.</p>
  </>
}
