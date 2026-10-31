import type { FreightIcmsReference } from './icms'

type Props = { reference: FreightIcmsReference | null; operationDate: string; origin: string; destination: string; adjusted?: boolean }

export function IcmsReference({ reference, operationDate, origin, destination, adjusted = false }: Props) {
  if (!reference) return <p className="quote-caption">{!operationDate ? `${origin === destination ? 'Operação interna: selecione' : 'Selecione'} a data para consultar a referência de ICMS.` : origin === destination ? 'Operação interna: não há alíquota verificada para esta UF e data no PROA. Informe e confirme o ICMS do frete na composição comercial.' : 'Não há referência de ICMS disponível para esta rota e data. Informe e confirme a alíquota na composição comercial.'}</p>
  return <p className="quote-caption">
    {adjusted ? 'ICMS ajustado manualmente. ' : 'Preenchimento automático do ICMS. '}
    ICMS {reference.scope === 'INTERSTATE' ? 'interestadual' : 'interno'} de referência: {reference.percent}% para {reference.origin} → {reference.destination}.
    {' '}<a href={reference.source} target="_blank" rel="noreferrer">{reference.sourceLabel}</a>.
    {' '}Referência geral para transporte rodoviário {reference.scope === 'INTRASTATE' ? 'intermunicipal' : 'interestadual'} de cargas; confirme benefícios e regime tributário da transportadora.
    {reference.requiresRevalidation && ' Para a data futura, a cotação usa a referência conhecida; revalide antes da operação.'}
  </p>
}
