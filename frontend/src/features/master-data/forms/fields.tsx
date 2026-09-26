import type { MasterDataPayload } from '../types'
export type FieldsProps = { values: MasterDataPayload; set: (field: string, value: string | number | null) => void; companyId: string }
export function InputField({ label, field, values, set, type = 'text', required = false, maxLength = 160 }: FieldsProps & { label: string; field: string; type?: string; required?: boolean; maxLength?: number }) {
  return <label className="md-field">{label}{required ? ' *' : ''}<input value={String(values[field] ?? '')} onChange={e => set(field, e.target.value)} type={type} required={required} maxLength={maxLength} step={type === 'number' ? 'any' : undefined} /></label>
}
