/** Public official calculator, isolated browser; stores no cookies or CSRF values. */
import { chromium } from '@playwright/test'
import { writeFile } from 'node:fs/promises'
const cases = [
  { table: 'A', cargo: 'Granel sólido', axles: 6, km: 1000, total: '8.244,11' },
  {
    table: 'B',
    cargo: 'Granel sólido',
    axles: 9,
    km: 2434,
    total: '20.337,47',
  },
  { table: 'C', cargo: 'Carga Geral', axles: 3, km: 250, total: '1.304,34' },
  { table: 'D', cargo: 'Granel líquido', axles: 7, km: 840, total: '5.433,11' },
  {
    table: 'B',
    cargo: 'Conteinerizada',
    axles: 6,
    km: 500,
    total: '7.123,84',
    emptyReturn: true,
  },
]
const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1366, height: 900 } })
const results = []
try {
  for (const item of cases) {
    await page.goto('https://calculadorafrete.antt.gov.br/')
    await page
      .locator('#Filtro_IdTipoCarga')
      .selectOption({ label: item.cargo })
    await page.locator('#Filtro_NumeroEixos').selectOption(String(item.axles))
    await page.locator('#Filtro_Distancia').fill(String(item.km))
    for (const [id, desired] of [
      ['Filtro_CargaLotacao', ['A', 'C'].includes(item.table)],
      ['Filtro_AltoDesempenho', ['C', 'D'].includes(item.table)],
      ['Filtro_RetornoVazio', !!item.emptyReturn],
    ]) {
      const input = page.locator('#' + id)
      if ((await input.isChecked()) !== desired)
        await input.locator('..').click()
    }
    await page.getByRole('button', { name: 'Calcular', exact: true }).click()
    await page
      .locator('.texto-resultado')
      .getByText(new RegExp(item.total.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
      .first()
      .waitFor({ timeout: 20000 })
    const text = await page.locator('.texto-resultado').innerText()
    results.push({
      ...item,
      official_result_text: text,
      comparison: 'MATCH',
      source: page.url(),
    })
    await page.screenshot({
      path: `../docs/final-acceptance/evidence/antt-official-${item.table}${item.emptyReturn ? '-return' : ''}.png`,
      fullPage: true,
    })
  }
  await writeFile(
    '../docs/final-acceptance/evidence/antt-official-browser.json',
    JSON.stringify(
      { checked_on: new Date().toISOString(), cases: results },
      null,
      2,
    ),
  )
  console.log(
    'Official calculator:',
    results.length,
    'independent A/B/C/D cases matched.',
  )
} finally {
  await browser.close()
}
