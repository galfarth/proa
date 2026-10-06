import { MaterialField } from '../../../components/forms/MaterialField'
import { InputField, type FieldsProps } from './fields'

export function UnitFields({ locked, ...props }: FieldsProps & { locked: boolean }) {
  return <>
    <InputField {...props} field="symbol" label="Símbolo" required maxLength={20} disabled={locked} />
    <MaterialField className="md-field" label={<>Dimensão *</>}><select value={String(props.values.measurement_dimension ?? '')} required disabled={locked}
        onChange={event => props.set('measurement_dimension', event.target.value)}>
        <option value="" disabled>Selecione a dimensão</option>
        <option value="MASS">Massa</option><option value="COUNT">Contagem</option>
        <option value="VOLUME">Volume</option><option value="OTHER">Outra</option>
      </select>
    </MaterialField>
    <MaterialField className="md-field" label={<>Casas decimais *</>}><input type="number" required min={0} max={6} step={1} disabled={locked}
        value={String(props.values.decimal_precision ?? '')}
        onChange={event => props.set('decimal_precision', event.target.value === '' ? '' : Number(event.target.value))} />
    </MaterialField>
    <p className="md-field-note">{locked
      ? 'Código, símbolo, dimensão e casas decimais são preservados para manter o significado das operações anteriores. Para alterá-los, cadastre uma nova unidade.'
      : 'Após salvar, código, símbolo, dimensão e casas decimais não poderão ser alterados.'}</p>
    <p className="md-field-note">As cotações utilizam atualmente toneladas (TON), quilogramas (KG) e unidades (UNIT). Cadastrar outra unidade não habilita conversões automáticas.</p>
  </>
}
