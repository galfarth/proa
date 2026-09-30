import type { MasterDataPayload } from '../types'
export type FieldsProps = { values: MasterDataPayload; set: (field: string, value: string | number | null) => void; companyId: string }
export function InputField({ label, field, values, set, type = 'text', required = false, maxLength = 160, disabled = false, pattern }: FieldsProps & { label: string; field: string; type?: string; required?: boolean; maxLength?: number; disabled?: boolean; pattern?: string }) {
  return <label className="md-field">{label}{required ? ' *' : ''}<input value={String(values[field] ?? '')} onChange={e => set(field, e.target.value)} type={type} required={required} maxLength={maxLength} disabled={disabled} pattern={pattern} step={type === 'number' ? 'any' : undefined} /></label>
}
