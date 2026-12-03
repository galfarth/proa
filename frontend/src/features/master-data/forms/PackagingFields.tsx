import { InputField, type FieldsProps } from './fields'

type Choice = { value: string; title: string; hint: string }

const kinds: Choice[] = [
  { value: 'UNITIZED', title: 'Em volumes contáveis', hint: 'Big bag, saco, IBC, caixa: a carga é contada por embalagem.' },
  { value: 'BULK', title: 'A granel', hint: 'Sem embalagem individual; a quantidade vai direto em t, kg ou L.' },
  { value: 'UNKNOWN', title: 'Ainda não sei', hint: 'Fica salvo, mas o cálculo de quantidade aguarda a medida.' },
]
const dimensions: Choice[] = [
  { value: 'MASS', title: 'Pelo peso', hint: 'Ex.: big bag de 1.000 kg, saco de 50 kg.' },
  { value: 'VOLUME', title: 'Pelo volume', hint: 'Ex.: IBC de 1.000 litros.' },
]
const counts: Choice[] = [
  { value: 'UN', title: 'Unidades (UN)', hint: 'Big bag, IBC, caixa.' },
  { value: 'SC', title: 'Sacos (SC)', hint: 'Sacaria.' },
]

function ChoiceGroup({ legend, name, options, value, onChange }: { legend: string; name: string; options: Choice[]; value: string; onChange: (value: string) => void }) {
  return <fieldset className="md-choice">
    <legend>{legend}</legend>
    <div className="md-choice__options">{options.map(option => <label key={option.value} className={option.value === value ? 'is-on' : ''}>
      <input type="radio" name={name} value={option.value} checked={option.value === value} onChange={() => onChange(option.value)} />
      <span><strong>{option.title}</strong><small>{option.hint}</small></span>
    </label>)}</div>
  </fieldset>
}

/** Packaging measure in plain words; stored values are unchanged (UNITIZED/BULK, MASS/VOLUME). */
export function PackagingFields(props: FieldsProps) {
  const kind = String(props.values.packaging_kind ?? 'UNKNOWN')
  const dimension = String(props.values.measurement_dimension ?? 'MASS')
  const clearMeasure = () => { props.set('nominal_weight_kg', null); props.set('nominal_capacity', null); props.set('capacity_unit_symbol', null) }
  return <>
    <ChoiceGroup legend="Como a carga vai nesta embalagem?" name="packaging_kind" options={kinds} value={kind} onChange={next => {
      props.set('packaging_kind', next)
      if (next !== 'UNITIZED') { clearMeasure(); props.set('count_unit_symbol', null); return }
      if (dimension === 'VOLUME') props.set('capacity_unit_symbol', 'L')
      if (!props.values.count_unit_symbol) props.set('count_unit_symbol', 'UN')
    }} />
    {kind === 'UNITIZED' && <>
      <ChoiceGroup legend="Cada embalagem é medida…" name="measurement_dimension" options={dimensions} value={dimension} onChange={next => {
        props.set('measurement_dimension', next); clearMeasure()
        // Volume capacity is always in litres: the only volume unit the conversion accepts.
        if (next === 'VOLUME') props.set('capacity_unit_symbol', 'L')
      }} />
      {dimension === 'MASS'
        ? <InputField {...props} field="nominal_weight_kg" label="Peso de cada embalagem (kg)" required />
        : <InputField {...props} field="nominal_capacity" label="Capacidade de cada embalagem (litros)" required />}
      <ChoiceGroup legend="Como as embalagens são contadas?" name="count_unit_symbol" options={counts} value={String(props.values.count_unit_symbol ?? '')} onChange={next => props.set('count_unit_symbol', next)} />
    </>}
  </>
}
