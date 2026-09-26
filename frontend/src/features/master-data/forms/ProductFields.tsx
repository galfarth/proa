import { SearchableSelect } from '../SearchableSelect'
import type { FieldsProps } from './fields'
export function ProductFields({ values, set, companyId }: FieldsProps) {
  return <><SearchableSelect resource="units" label="Unidade sugerida" value={String(values.default_unit_id ?? '')} onChange={r => set('default_unit_id', r?.id ?? null)} />
    <SearchableSelect resource="packagings" companyId={companyId} label="Embalagem sugerida" value={String(values.default_packaging_id ?? '')} onChange={r => set('default_packaging_id', r?.id ?? null)} />
    <p className="md-caption">Os padrões sugerem o preenchimento e podem ser alterados na demanda.</p></>
}
