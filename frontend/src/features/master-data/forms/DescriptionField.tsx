import { MaterialField } from '../../../components/forms/MaterialField'
import type { FieldsProps } from './fields'
export function DescriptionField({ values, set }: FieldsProps) {
  return <MaterialField className="md-field md-field--wide" label={<>Descrição</>}><textarea maxLength={4000} value={String(values.description ?? '')} onChange={e => set('description', e.target.value)} rows={3} /></MaterialField>
}
