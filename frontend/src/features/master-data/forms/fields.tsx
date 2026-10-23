import { MaterialField } from '../../../components/forms/MaterialField'
import type { MasterDataPayload } from '../types'
export type FieldsProps = { fieldErrors?: Record<string,string>; values: MasterDataPayload; set: (field: string, value: string | number | null | string[]) => void; companyId: string; applyAuto?: (values: MasterDataPayload, source: string) => void; automatic?: Record<string, string> }
export function InputField({ label, field, values, set, type = 'text', required = false, maxLength = 160, disabled = false, pattern, automatic, fieldErrors }: FieldsProps & { label: string; field: string; type?: string; required?: boolean; maxLength?: number; disabled?: boolean; pattern?: string }) {
  return <MaterialField error={fieldErrors?.[field]} className="md-field" label={<>{label}{required ? ' *' : ''}</>}><input aria-label={label} value={String(values[field] ?? '')} onChange={e => set(field, e.target.value)} type={type} required={required} maxLength={maxLength} disabled={disabled} pattern={pattern} step={type === 'number' ? 'any' : undefined} />{automatic?.[field] && <small className="md-caption">Preenchido por {automatic[field]} • editável</small>}</MaterialField>
}
