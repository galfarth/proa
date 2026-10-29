/** Real Auth and API; uses only the isolated demonstration identity. No trace/tokens saved. */
import { chromium } from '@playwright/test'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
const actor = JSON.parse(
  await readFile('../.tmp/final-demo-private.json', 'utf8'),
).actors.SHIPPER
const out = '../docs/final-acceptance/charts'
await mkdir(out, { recursive: true })
const browser = await chromium.launch()
const context = await browser.newContext({
  hasTouch: true,
  viewport: { width: 1440, height: 1000 },
})
const page = await context.newPage(),
  report = { checkedAt: new Date().toISOString(), checks: [], errors: [] }
let stage = 'login'
page.on('pageerror', () => report.errors.push({ stage, type: 'PAGE_ERROR' }))
page.on('console', (message) => {
  if (message.type() === 'error')
    report.errors.push({ stage, type: 'CONSOLE_ERROR' })
})
function check(name, passed) {
  report.checks.push({ name, passed: !!passed })
  if (!passed) throw Error('CHECK_FAILED')
}
async function inspect(name) {
  stage = name
  const charts = page.locator('.data-chart')
  await charts.first().waitFor({ timeout: 120000 })
  const count = await charts.count()
  for (let i = 0; i < count; i++) {
    const chart = charts.nth(i),
      label = await chart.getAttribute('aria-label'),
      first = chart.locator('svg [role="button"]').first()
    await chart.getByRole('table').waitFor()
    check(
      `${name}/${label}: values without hover`,
      (await chart.locator('tbody tr').count()) > 0,
    )
    await first.hover()
    await chart.getByRole('tooltip').waitFor()
    check(`${name}/${label}: hover`, true)
    await first.focus()
    await first.press('Escape')
    check(
      `${name}/${label}: Escape`,
      (await chart.getByRole('tooltip').count()) === 0,
    )
    await first.press('Enter')
    await chart.getByRole('tooltip').waitFor()
    check(`${name}/${label}: keyboard`, true)
    await chart.screenshot({ path: `${out}/${name}-${i}-1440.png` })
  }
  for (const width of [768, 390]) {
    await page.setViewportSize({ width, height: 1000 })
    for (let i = 0; i < count; i++) {
      const chart = charts.nth(i),
        point = chart.locator('svg [role="button"]').first()
      await point.tap()
      await chart.getByRole('tooltip').waitFor()
      check(`${name}/${i}: touch ${width}`, true)
      await chart.screenshot({ path: `${out}/${name}-${i}-${width}.png` })
    }
    const overflow = await page.evaluate(() => ({
      ok: document.documentElement.scrollWidth <= innerWidth,
      width: document.documentElement.scrollWidth,
      inner: innerWidth,
      fixed: [...document.querySelectorAll('body *')]
        .filter((e) => getComputedStyle(e).position === 'fixed')
        .map((e) => ({
          tag: e.tagName,
          cls: e.className,
          x: e.getBoundingClientRect().x,
          right: e.getBoundingClientRect().right,
          width: e.getBoundingClientRect().width,
        })),
      items: [...document.querySelectorAll('body *')]
        .filter((e) => {
          if (
            e.getBoundingClientRect().right <= innerWidth + 1 ||
            getComputedStyle(e).position === 'fixed'
          )
            return false
          let p = e.parentElement
          while (p && p !== document.body) {
            if (
              ['auto', 'scroll', 'hidden', 'clip'].includes(
                getComputedStyle(p).overflowX,
              ) &&
              p.getBoundingClientRect().right <= innerWidth + 1
            )
              return false
            p = p.parentElement
          }
          return true
        })
        .slice(0, 15)
        .map((e) => ({
          tag: e.tagName,
          cls: e.className?.baseVal ?? e.className,
          width: e.getBoundingClientRect().width,
        })),
    }))
    if (!overflow.ok) {
      report.errors.push({ stage, overflow })
      await page.screenshot({
        path: `${out}/overflow-${name}-${width}.png`,
        fullPage: true,
      })
    }
    check(`${name}: no page overflow ${width}`, overflow.ok)
  }
  await page.setViewportSize({ width: 1440, height: 1000 })
}
try {
  await page.goto('http://127.0.0.1:5173/login')
  await page.getByLabel('E-mail', { exact: true }).fill(actor.email)
  await page.getByLabel('Senha', { exact: true }).fill(actor.password)
  await page.getByRole('button', { name: /^Entrar/ }).click()
  await page.waitForURL('**/app', { timeout: 45000 })
  await page.getByRole('button', { name: 'Abrir análise por período' }).click()
  await inspect('analytics')
  const bars = page.locator('.proa-distribution .chart-value__target')
  for (let i = 0; i < (await bars.count()); i++) {
    await bars.nth(i).hover()
    await page.locator('.proa-distribution [role="tooltip"]').waitFor()
    check(
      `Dashboard distribution ${i}: tooltip and fixed count`,
      (await bars.nth(i).innerText()).trim().length > 0,
    )
  }

  stage = 'historical'
  await page.goto('http://127.0.0.1:5173/app/intelligence/predictions')
  await page
    .getByRole('button', { name: 'Executar análise histórica', exact: true })
    .click()
  await page
    .getByRole('heading', {
      name: 'Valor observado e estimado (R$/t)',
      exact: true,
    })
    .waitFor({ timeout: 120000 })
  await inspect('historical')
  const methods = page.locator('.intel-bars .chart-value__target')
  for (let i = 0; i < (await methods.count()); i++) {
    await methods.nth(i).hover()
    await page.locator('.intel-bars [role="tooltip"]').waitFor()
    check(
      `Model ${i}: hover and fixed value`,
      (await methods.nth(i).innerText()).includes('MAE'),
    )
  }
  stage = 'antt'
  await page.goto('http://127.0.0.1:5173/app/intelligence/antt')
  await page
    .getByRole('heading', {
      name: 'Simulador de Piso Mínimo ANTT',
      exact: true,
    })
    .waitFor()
  await page.getByLabel('UF de origem').selectOption('SC')
  await page.getByLabel('UF de destino').selectOption('MT')
  await page.getByLabel('Data da operação').fill('2026-10-28')
  await page.getByLabel('Tipo de carga ANTT').selectOption('Granel sólido')
  await page.getByLabel('Número de eixos').selectOption('6')
  await page.getByLabel('Distância rodoviária (km)').fill('1000')
  for (const [name, answer] of [
    [/É composição veicular/, 'Sim'],
    [/alto desempenho/, 'Não'],
    [/Retorno vazio/, 'Não'],
  ])
    await page
      .getByRole('group', { name })
      .getByRole('radio', { name: answer, exact: true })
      .check()
  await page.getByLabel('Pedágio da operação (R$)').fill('0')
  await page.getByLabel(/Confirmo que é transporte remunerado/).check()
  await page.getByLabel(/Confirmo a distância rodoviária/).check()
  await page.getByRole('button', { name: 'Calcular', exact: true }).click()
  await page
    .getByRole('region', { name: 'Comparação por categoria ANTT', exact: true })
    .waitFor({ timeout: 60000 })
  await inspect('antt')
  const composition = page.getByLabel('Composição do piso mínimo', {
    exact: true,
  })
  await composition.getByRole('button').first().focus()
  await composition.getByRole('tooltip').waitFor()
  check(
    'ANTT composition: keyboard and zero return visible',
    /Retorno:\s*R\$\s*0,00/.test(await composition.innerText()),
  )
  const demo = JSON.parse(
    await readFile('../.tmp/final-demo-private.json', 'utf8'),
  )
  stage = 'contract progress'
  await page.goto(
    `http://127.0.0.1:5173/app/contracts/${demo.flow.contract.id}`,
  )
  await page
    .getByRole('heading', {
      name: demo.flow.contract.contract_number,
      exact: true,
    })
    .waitFor()
  const progress = page.getByRole('button', { name: /Volume realizado:/ })
  await progress.hover()
  await page.getByRole('tooltip').waitFor()
  check('Contract progress: hover', true)
  await progress.focus()
  await progress.press('Escape')
  await progress.press('Enter')
  await page.getByRole('tooltip').waitFor()
  check('Contract progress: keyboard', true)
  await page.setViewportSize({ width: 390, height: 1000 })
  await progress.tap()
  await page.getByRole('tooltip').waitFor()
  check('Contract progress: touch', true)
  await page.screenshot({ path: `${out}/contract-390.png`, fullPage: true })
  check('No page/console errors', report.errors.length === 0)
  report.status = 'PASSED'
} catch (error) {
  report.status = 'FAILED'
  report.errors.push({ stage, type: error.name })
} finally {
  await writeFile(`${out}/live-results.json`, JSON.stringify(report, null, 2))
  await browser.close()
  console.log(
    JSON.stringify({
      status: report.status,
      checks: report.checks.length,
      errors: report.errors,
    }),
  )
}
