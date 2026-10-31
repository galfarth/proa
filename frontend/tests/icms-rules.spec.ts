import { test, expect } from '@playwright/test'
import { freightIcmsReference, interstateIcms } from '../src/features/intelligence/icms'
import { UFS } from '../src/utils/uf'

test('ICMS interestadual respeita sentido da rota e exceção do Espírito Santo', () => {
  expect(interstateIcms('SC', 'GO')).toBe(7)
  expect(interstateIcms('SP', 'AM')).toBe(7)
  expect(interstateIcms('SP', 'ES')).toBe(7)
  expect(interstateIcms('ES', 'SP')).toBe(12)
  expect(interstateIcms('AM', 'SP')).toBe(12)
  expect(interstateIcms('SC', 'SP')).toBe(12)
  expect(interstateIcms('AM', 'AM')).toBeNull()
  expect(interstateIcms('XX', 'SP')).toBeNull()
  expect(interstateIcms('', 'SP')).toBeNull()
  for (const origin of UFS) for (const destination of UFS) {
    if (origin !== destination) expect([7, 12]).toContain(interstateIcms(origin, destination))
  }
})

test('ICMS interno usa regra de frete verificada e fonte própria da UF', () => {
  const am = freightIcmsReference('AM', 'AM', '2026-10-31')
  expect(am).toMatchObject({ percent: 20, scope: 'INTRASTATE', requiresRevalidation: false })
  expect(am?.source).toContain('imprensaoficial.am.gov.br')
  expect(freightIcmsReference('SC', 'SC', '2026-10-31')?.percent).toBe(17)
  expect(freightIcmsReference('SP', 'SP', '2026-10-31')?.percent).toBe(12)
  // Não usar uma alíquota interestadual nem de mercadorias como fallback interno.
  expect(freightIcmsReference('AP', 'AP', '2026-10-31')).toBeNull()
})

test('referência respeita cobertura temporal e sinaliza uso de data futura', () => {
  expect(freightIcmsReference('AM', 'AM', '2026-09-29')).toBeNull()
  expect(freightIcmsReference('AM', 'AM', '')).toBeNull()
  expect(freightIcmsReference('SC', 'GO', '1989-12-31')).toBeNull()
  expect(freightIcmsReference('AM', 'AM', '2026-02-31')).toBeNull()
  expect(freightIcmsReference('AM', 'AM', 'invalid')).toBeNull()
  expect(freightIcmsReference('AM', 'AM', '2027-01-15')).toMatchObject({ percent: 20, requiresRevalidation: true })
})
