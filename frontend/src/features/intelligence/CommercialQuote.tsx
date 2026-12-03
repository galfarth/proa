import { useEffect, useRef, useState } from 'react'
import { Button } from '../../components/ui/Button'
import { Field } from '../quotation/ui'
import { errorMessage, request } from '../quotation/api'
import { money } from '../quotation/format'
import type { FloorResult } from './IntelligenceResults'
import { freightIcmsReference } from './icms'
import { IcmsReference } from './IcmsReference'

type Result = Record<'driver' | 'driver_per_ton' | 'carrier' | 'carrier_per_ton' | 'company_per_ton', string | number>

export function CommercialQuote({ floor, companyId, branchId }: { floor: FloorResult; companyId?: string; branchId?: string }) {
  const reference = freightIcmsReference(floor.parameters.origin, floor.parameters.destination, floor.parameters.operation_date)
  const suggestedIcms = reference?.percent
  const [radius, setRadius] = useState('')
  const [weight, setWeight] = useState('')
  const [icms, setIcms] = useState(suggestedIcms == null ? '' : String(suggestedIcms))
  const [margin, setMargin] = useState('')
  const [result, setResult] = useState<Result>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const controller = useRef<AbortController | null>(null)
  useEffect(() => () => controller.current?.abort(), [])
  function invalidate() { controller.current?.abort(); setBusy(false); setResult(undefined); setError('') }
  async function calculate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    controller.current?.abort()
    const pending = new AbortController(); controller.current = pending
    setBusy(true); setError(''); setResult(undefined)
    try {
      const calculated = await request<Result>('/intelligence/antt/commercial', {
        company_id: companyId, branch_id: branchId, calculation_id: floor.calculation_id,
        radius_km: radius, weight_t: weight, icms_percent: icms, margin_percent: margin,
      }, 'POST', pending.signal)
      if (!pending.signal.aborted) setResult(calculated)
    } catch (cause) { if (!pending.signal.aborted) setError(errorMessage(cause)) } finally { if (!pending.signal.aborted) setBusy(false) }
  }
  return <section className="quote-panel"><h3>Composição comercial da planilha</h3>
    <p className="quote-caption">Separada do piso ANTT. O raio é somado à distância apenas nesta composição. O pedágio informado no cálculo é adicionado depois do divisor. A fórmula informada não contempla retorno vazio obrigatório; nesse caso a composição é bloqueada.</p>
    {floor.requires_revalidation && <p role="status" className="intel-alert">Esta composição usa uma simulação para cotação. {floor.validity_note}</p>}
    <form onSubmit={calculate} onChange={invalidate}>
      <div className="quote-grid">
        <Field label="Raio adicional (km)" type="number" min="0" step="0.001" required value={radius} onChange={event => setRadius(event.target.value)} />
        <Field label="Peso (t)" type="number" min="0.001" step="0.001" required value={weight} onChange={event => setWeight(event.target.value)} />
        <Field label="ICMS do frete (%)" type="number" min="0" max="99.9999" step="0.0001" required value={icms} onChange={event => setIcms(event.target.value)} />
        <Field label="Margem da transportadora (%)" type="number" min="0" max="99.9999" step="0.0001" required value={margin} onChange={event => setMargin(event.target.value)} />
      </div>
      <IcmsReference reference={reference} operationDate={floor.parameters.operation_date} origin={floor.parameters.origin} destination={floor.parameters.destination} adjusted={!!reference && icms !== String(reference.percent)} />
      {reference && icms !== String(reference.percent) && <Button type="button" variant="outline" onClick={() => { invalidate(); setIcms(String(reference.percent)) }}>Usar ICMS de referência ({reference.percent}%)</Button>}
      <p className="quote-caption">Divisor = 1 − ICMS − margem. Frete da empresa por tonelada = frete da transportadora por tonelada / 0,95075. A soma de ICMS e margem deve ser inferior a 100%.</p>
      <Button type="submit" disabled={busy || !companyId || !branchId}>{busy ? 'Calculando…' : 'Calcular composição comercial'}</Button>
    </form>
    {error && <p role="alert">{error}</p>}
    {result && <div className="commercial-total" role="status"><span>Frete empresa por tonelada</span><strong>{money(String(result.company_per_ton))}<small>/t</small></strong><span>É o frete a ser pago.</span></div>}
    {result && <details><summary>Memória da composição comercial</summary>
      <p>Motorista com raio = ({floor.parameters.distance_km} km + {radius} km) × CCD {floor.CCD} + CC {money(floor.CC)} = {money(String(result.driver))}.</p>
      <p>Transportadora = motorista com raio / (1 − {icms}% de ICMS do frete − {margin}% de margem) + pedágio de {money(floor.parameters.toll_value)} = {money(String(result.carrier))}.</p>
      <p>Empresa por tonelada = transportadora / {weight} t / (1 − 4% de ICMS comercial − 0,925% de PIS/COFINS) = {money(String(result.company_per_ton))}.</p>
      <p className="quote-caption">Percentuais e bases são premissas da planilha fornecida, não determinação fiscal. Valores intermediários mantêm precisão antes do arredondamento.</p>
    </details>}
    {result && <dl className="quote-facts">{[
      ['Piso motorista com raio', result.driver], ['Motorista por tonelada', result.driver_per_ton],
      ['Frete transportadora', result.carrier], ['Transportadora por tonelada', result.carrier_per_ton],
    ].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{money(String(value))}</dd></div>)}</dl>}
  </section>
}
