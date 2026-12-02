import { MaterialField } from '../../../components/forms/MaterialField'
import type { FieldsProps } from './fields'
import { vehicleCategories } from '../vehicleTypes'

export function VehicleTypeFields({ values, set, fieldErrors }: FieldsProps) {
  const category = String(values.category ?? 'RIGID')
  return <>
    <MaterialField className="md-field" label={<>Categoria *</>}><select aria-label="Categoria" required value={category} onChange={event => set('category', event.target.value)}>
      {Object.entries(vehicleCategories).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
    </select></MaterialField>
    <MaterialField className="md-field" error={fieldErrors?.axle_count} label={<>Quantidade de eixos *</>}><input aria-label="Quantidade de eixos" type="number" required min={2} max={12} step={1}
      value={String(values.axle_count ?? '')} onChange={event => set('axle_count', event.target.value === '' ? null : Number(event.target.value))} /></MaterialField>
    <p className="md-field-note">{category === 'COMBINATION'
      ? 'Informe os eixos da composição inteira (cavalo + reboques), como na tabela de piso mínimo da ANTT. Ex.: carreta 5 eixos, bitrem 7 eixos, rodotrem 9 eixos.'
      : category === 'TRACTOR' ? 'Informe somente os eixos da unidade tratora (4x2 = 2 eixos; 6x2 e 6x4 = 3 eixos).'
        : 'Informe o total de eixos do veículo. Inclua a quantidade no nome para facilitar a escolha (ex.: Truck 3 eixos).'}</p>
  </>
}
