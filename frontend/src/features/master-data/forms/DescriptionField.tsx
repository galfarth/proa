import type { FieldsProps } from './fields'
export function DescriptionField({ values, set }: FieldsProps) {
  return <label className="md-field md-field--wide">Descrição<textarea maxLength={4000} value={String(values.description ?? '')} onChange={e => set('description', e.target.value)} rows={3} /></label>
}
