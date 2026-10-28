import { InputField, type FieldsProps } from './fields'

export function PackagingFields(props: FieldsProps) {
  const kind = String(props.values.packaging_kind ?? 'UNKNOWN')
  const dimension = String(props.values.measurement_dimension ?? 'MASS')
  return <>
    <label className="md-field"><span>Forma de movimentação</span><select value={kind} onChange={event => {
      const next = event.target.value
      props.set('packaging_kind', next)
      if (next !== 'UNITIZED') { props.set('nominal_weight_kg', null); props.set('nominal_capacity', null); props.set('capacity_unit_symbol', null) }
    }}><option value="UNITIZED">Unitizada</option><option value="BULK">Granel</option><option value="UNKNOWN">Medida pendente</option></select></label>
    {kind === 'UNITIZED' && <>
      <label className="md-field"><span>Tipo de medida</span><select value={dimension} onChange={event => { const next = event.target.value; props.set('measurement_dimension', next); props.set('nominal_weight_kg', null); props.set('nominal_capacity', null); props.set('capacity_unit_symbol', null) }}><option value="MASS">Massa</option><option value="VOLUME">Volume</option></select></label>
      {dimension === 'MASS' ? <InputField {...props} field="nominal_weight_kg" label="Peso nominal (kg)" required /> : <><InputField {...props} field="nominal_capacity" label="Capacidade nominal" required /><label className="md-field"><span>Unidade de volume</span><select value={String(props.values.capacity_unit_symbol ?? '')} required onChange={event => props.set('capacity_unit_symbol', event.target.value)}><option value="">Selecione</option><option value="L">L</option></select></label></>}
      <label className="md-field"><span>Unidade de contagem</span><select value={String(props.values.count_unit_symbol ?? '')} required onChange={event => props.set('count_unit_symbol', event.target.value)}><option value="">Selecione</option><option value="UN">UN</option><option value="SC">SC</option></select></label>
    </>}
    {kind === 'BULK' && <p className="md-caption">A quantidade é informada diretamente; não existe contagem de embalagens.</p>}
    {kind === 'UNKNOWN' && <p className="md-caption">O cálculo permanecerá bloqueado até a medida nominal ser confirmada.</p>}
  </>
}
