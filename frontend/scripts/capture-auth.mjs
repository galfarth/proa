// Visual fixtures only; no example identity/password is prefilled by the app.
import { chromium } from '@playwright/test'
import { mkdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const output = fileURLToPath(new URL('../../docs/validation/auth/', import.meta.url))
const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL })
const page = await browser.newPage()
await page.clock.install()
await page.clock.pauseAt(new Date())
const routes = ['login', 'forgot-password', 'verify-code', 'reset-password', 'password-changed', 'first-access', 'activation-complete', 'auth/loading']
const report = { browser: browser.version(), checks: [], errors: [] }
page.on('pageerror', error => report.errors.push(error.message))
page.on('console', message => { if (['error', 'warning'].includes(message.type())) report.errors.push(message.text()) })
page.on('response', response => { if (response.status() >= 400) report.errors.push(`${response.status()} ${response.url()}`) })

async function open(route) {
  await page.goto(`http://127.0.0.1:5173/${route === 'verify-code' ? 'forgot-password' : route}`)
  if (route === 'forgot-password' || route === 'verify-code') {
    await page.getByLabel('E-mail *', { exact: true }).fill('gabriel@empresa.com')
    if (route === 'verify-code') {
      await page.getByRole('button', { name: 'Enviar código' }).click()
      const first = page.getByLabel('Dígito 1 de 6')
      await first.fill('482')
      await first.focus()
      await first.evaluate(input => input.setSelectionRange(1, 1))
    }
  }
  if (route === 'reset-password') {
    await page.getByLabel('Nova senha *', { exact: true }).fill('Exemplo123')
    await page.getByLabel('Confirmar senha *', { exact: true }).fill('Exemplo123')
  }
  if (route === 'first-access') {
    await page.getByLabel('Código do convite *', { exact: true }).fill('PROA-2026-8F3K')
    await page.getByLabel('CPF *', { exact: true }).fill('00000000000')
  }
  if (route !== 'verify-code') await page.locator('h1').focus()
  await page.evaluate(async () => {
    await document.fonts.ready
    await Promise.all([...document.images].map(image => image.decode()))
    window.scrollTo(0, 0)
  })
}

for (const route of routes) {
  const slug = route.replace('auth/', '')
  const folder = path.join(output, slug)
  await mkdir(folder, { recursive: true })
  for (const width of [route === 'login' ? 1600 : 1440, 1600, 1366, 1024, 768, 390].filter((value, index, array) => array.indexOf(value) === index)) {
    const native = width === (route === 'login' ? 1600 : 1440)
    const height = route === 'login' && native ? 871 : width === 390 ? 844 : 900
    await page.setViewportSize({ width, height })
    await open(route)
    report.checks.push({ route: `/${route}`, width, height, card: await page.locator('.auth-card').boundingBox(),
      horizontalOverflow: await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),
      allImagesLoaded: await page.locator('img').evaluateAll(images => images.every(image => image.complete && image.naturalWidth > 0)),
    })
    if (native || width === 390 || width === 768) {
      await page.screenshot({ path: path.join(folder, native ? 'implementation.png' : `responsive-${width}.png`), fullPage: true })
    }
  }
}
await writeFile(path.join(output, 'verification.json'), JSON.stringify(report, null, 2) + '\n')
await browser.close()
if (report.errors.length || report.checks.some(check => check.horizontalOverflow || !check.allImagesLoaded)) throw new Error('Visual capture checks failed')
console.log(`${report.checks.length} viewport checks; no console/network errors, broken images or horizontal overflow.`)
