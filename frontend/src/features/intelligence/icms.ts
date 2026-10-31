import { UFS } from '../../utils/uf'

export const ICMS_REVIEWED_ON = '2026-10-31'
const SENATE_SOURCE = 'https://legis.senado.leg.br/norma/586152/publicacao?tipoDocumento=RSF&tipoTexto=ATU'
const SOUTH_SOUTHEAST = ['PR', 'SC', 'RS', 'SP', 'RJ', 'MG']

export type FreightIcmsReference = {
  percent: number
  scope: 'INTERSTATE' | 'INTRASTATE'
  origin: string
  destination: string
  source: string
  sourceLabel: string
  reviewedOn: string
  requiresRevalidation: boolean
}

// These are reviewed general road-freight rates, not a company's effective tax.
// Coverage begins at the earliest ANTT release used by this module; it is not
// a claim about the legal effective date of each state's legislation.
const INTERNAL_COVERAGE_FROM = '2026-09-30'
const INTERNAL_REFERENCES: Record<string, Pick<FreightIcmsReference, 'percent' | 'source' | 'sourceLabel'>> = {
  AM: {
    percent: 20,
    source: 'https://legisla.imprensaoficial.am.gov.br/diario_am/10/2023/4/9750?modo=lista',
    sourceLabel: 'LC AM 19/1997, art. 12, I, b, alterado pela LC 244/2023',
  },
  SC: {
    percent: 17,
    source: 'https://legislacao.sef.sc.gov.br/Consulta/Views/Publico/DocumentoLegalViewer.ashx?id=29EAE3FF-ECC1-4474-932E-C5B7076FB788',
    sourceLabel: 'RICMS/SC, art. 26, I — Consulta COPAT 4/2021',
  },
  SP: {
    percent: 12,
    source: 'https://legislacao.fazenda.sp.gov.br/Paginas/art052.aspx',
    sourceLabel: 'RICMS/SP, art. 54, I',
  },
}

// General interstate road-freight reference: Senate Resolution 22/1989, art. 1.
export function interstateIcms(origin: string, destination: string): number | null {
  if (!UFS.includes(origin) || !UFS.includes(destination) || origin === destination) return null
  return SOUTH_SOUTHEAST.includes(origin) && !SOUTH_SOUTHEAST.includes(destination) ? 7 : 12
}

export function freightIcmsReference(origin: string, destination: string, operationDate: string): FreightIcmsReference | null {
  if (!UFS.includes(origin) || !UFS.includes(destination)) return null
  if (operationDate && (!/^\d{4}-\d{2}-\d{2}$/.test(operationDate) || Number.isNaN(Date.parse(operationDate)) || new Date(operationDate).toISOString().slice(0, 10) !== operationDate)) return null
  const interstate = interstateIcms(origin, destination)
  const rule = interstate == null
    ? operationDate >= INTERNAL_COVERAGE_FROM ? INTERNAL_REFERENCES[origin] : undefined
    : !operationDate || operationDate >= '1990-01-01' ? { percent: interstate, source: SENATE_SOURCE, sourceLabel: 'Resolução do Senado nº 22/1989, art. 1º' } : undefined
  if (!rule) return null
  return {
    ...rule, origin, destination, scope: interstate == null ? 'INTRASTATE' : 'INTERSTATE',
    reviewedOn: ICMS_REVIEWED_ON, requiresRevalidation: operationDate > ICMS_REVIEWED_ON,
  }
}
