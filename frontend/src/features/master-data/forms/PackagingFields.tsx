import { InputField, type FieldsProps } from './fields'

export function PackagingFields(props: FieldsProps) {
  const kind = String(props.values.packaging_kind ?? 'UNKNOWN')
  return <>
    <label className="md-field"><span>Forma de movimentação</span><select value={kind} onChange={event => {
      const next = event.target.value
      props.set('packaging_kind', next)
      if (next !== 'UNITIZED') props.set('nominal_weight_kg', null)
    }}><option value="UNITIZED">Unitizada</option><option value="BULK">Granel</option><option value="UNKNOWN">Peso pendente</option></select></label>
    {kind === 'UNITIZED' && <><InputField {...props} field="nominal_weight_kg" label="Peso nominal (kg)" required /><label className="md-field"><span>Unidade de contagem</span><select value={String(props.values.count_unit_symbol ?? '')} required onChange={event => props.set('count_unit_symbol', event.target.value)}><option value="">Selecione</option><option value="UN">UN</option><option value="SC">SC</option></select></label></>}
    {kind === 'BULK' && <p className="md-caption">A quantidade é informada diretamente em massa; não existe contagem de embalagens.</p>}
    {kind === 'UNKNOWN' && <p className="md-caption">O cálculo permanecerá bloqueado até o peso nominal ser confirmado.</p>}
  </>
}
