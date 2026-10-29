import { test } from 'node:test'
import assert from 'node:assert/strict'
import { chartNumber } from '../src/components/charts/values.ts'
test('Ausência e texto inválido não viram zero', () => {
  for (const value of [
    null,
    undefined,
    '',
    '  ',
    'abc',
    NaN,
    Infinity,
    -Infinity,
  ])
    assert.equal(chartNumber(value), null)
})
test('Zero e números negativos são preservados', () => {
  assert.equal(chartNumber('0'), 0)
  assert.equal(chartNumber(0), 0)
  assert.equal(chartNumber('-50.25'), -50.25)
  assert.equal(chartNumber('1244.11'), 1244.11)
})
