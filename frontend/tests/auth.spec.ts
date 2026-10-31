import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { beginRecovery, mockRecovery, verifyRecovery } from './recovery-fixtures'

async function freezeTime(page: Page) {
  await page.clock.install()
  await page.clock.pauseAt(new Date())
}

async function expectNoPersistence(page: Page) {
  expect(await page.evaluate(() => ({ local: localStorage.length, session: sessionStorage.length, cookies: document.cookie })))
    .toEqual({ local: 0, session: 0, cookies: '' })
}

test('recuperação valida código no provedor e salva senha somente após validação', async ({ page }) => {
  const calls = await mockRecovery(page)
  await page.goto('/')
  await expect(page).toHaveURL(/\/login$/)
  await page.getByRole('button', { name: 'Esqueci minha senha' }).click()
  await expect(page).toHaveURL(/\/forgot-password$/)
  const email = page.getByLabel('E-mail *', { exact: true })
  await page.getByRole('button', { name: 'Enviar código' }).click()
  await expect(email).toHaveAttribute('aria-invalid', 'true')
  await expect(email).toBeFocused()
  await email.fill('invalido')
  await page.getByRole('button', { name: 'Enviar código' }).click()
  await expect(page.getByRole('alert')).toHaveText('Informe um e-mail válido.')
  await email.fill('teste@example.com')
  await page.getByRole('button', { name: 'Enviar código' }).click()
  await expect(page.getByText(/Se houver uma conta com teste@example.com/)).toBeVisible()
  await page.getByRole('button', { name: 'Validar código', exact: true }).click()
  await expect(page.getByLabel('Dígito 1 de 6')).toBeFocused()
  await expect(page.getByRole('alert')).toHaveText('Preencha os 6 dígitos do código.')
  await page.getByLabel('Dígito 1 de 6').fill('123456')
  await page.getByRole('button', { name: 'Validar código', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('Código ou link inválido ou expirado')
  await expect(page).toHaveURL(/\/verify-code$/)
  expect(calls.update).toBe(0)
  await verifyRecovery(page)
  const password = page.getByLabel('Nova senha *', { exact: true })
  const confirmation = page.getByLabel('Confirmar senha *', { exact: true })
  for (const invalid of ['abc1', 'abcdefgh', '12345678']) {
    await password.fill(invalid)
    await confirmation.fill(invalid)
    await page.getByRole('button', { name: 'Salvar nova senha' }).click()
    await expect(password).toHaveAttribute('aria-invalid', 'true')
  }
  await password.fill('Teste1234')
  await confirmation.fill('Outra1234')
  await page.getByRole('button', { name: 'Salvar nova senha' }).click()
  await expect(confirmation).toHaveAttribute('aria-invalid', 'true')
  await expect(confirmation).toBeFocused()
  await confirmation.fill('Teste1234')
  await page.getByRole('button', { name: 'Salvar nova senha' }).click()
  await expect(page.getByRole('heading', { name: 'Senha atualizada' })).toBeVisible()
  await page.getByRole('button', { name: 'Voltar ao login' }).click()
  await expect(page).toHaveURL(/\/login$/)
  await expect(page.getByLabel('Senha', { exact: true })).toBeEmpty()
  expect(calls.recover).toBe(1)
  expect(calls.verify).toBe(2)
  expect(calls.update).toBe(1)
  expect(calls.logout).toBe(1)
  expect(await page.evaluate(() => sessionStorage.getItem('proa.password-recovery'))).toBeNull()
  expect(await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }))).not.toContain('Teste1234')
})

test('código: avanço, Backspace, setas, colagem e reenvio pelo provedor', async ({ page }) => {
  const calls = await mockRecovery(page)
  await freezeTime(page)
  await beginRecovery(page)
  const digit = (n: number) => page.getByLabel(`Dígito ${n} de 6`)
  await digit(1).pressSequentially('12')
  await expect(digit(1)).toHaveValue('1')
  await expect(digit(2)).toHaveValue('2')
  await expect(digit(3)).toBeFocused()
  await page.keyboard.press('Backspace')
  await expect(digit(2)).toBeFocused()
  await expect(digit(2)).toBeEmpty()
  await page.keyboard.press('ArrowLeft')
  await expect(digit(1)).toBeFocused()
  await page.keyboard.press('End')
  await expect(digit(6)).toBeFocused()
  await page.keyboard.press('Home')
  await expect(digit(1)).toBeFocused()
  await digit(1).evaluate(input => {
    const clipboardData = new DataTransfer()
    clipboardData.setData('text/plain', '98 76-54')
    input.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }))
  })
  for (const [index, value] of [...'987654'].entries()) await expect(digit(index + 1)).toHaveValue(value)
  await expect(digit(6)).toBeFocused()
  await page.keyboard.press('Backspace')
  await expect(digit(6)).toBeEmpty()
  await digit(6).fill('x')
  await expect(digit(6)).toBeEmpty()
  const resend = page.getByRole('button', { name: /Não recebeu/ })
  await expect(resend).toBeDisabled()
  for (let second = 0; second < 48; second++) await page.clock.runFor(1000)
  await expect(resend).toBeEnabled()
  await resend.click()
  await expect(page.getByRole('status')).toHaveText('Se houver uma conta com esse e-mail, novas instruções de recuperação serão enviadas.')
  expect(calls.recover).toBe(2)
  await expect(resend).toBeDisabled()
  for (let n = 1; n <= 6; n++) await expect(digit(n)).toBeEmpty()
  await page.getByRole('link', { name: '← Voltar', exact: true }).click()
  await expect(page).toHaveURL(/\/forgot-password$/)
})

test('primeiro acesso exige convite autenticado e não simula ativação', async ({ page }) => {
  await page.goto('/first-access')
  await expect(page.getByRole('alert')).toContainText('Abra o link de convite')
  await expect(page.getByRole('button', { name: 'Ativar conta' })).toBeDisabled()
  await page.goto('/activation-complete')
  await expect(page).toHaveURL(/first-access/)
  await expect(page.getByRole('heading', { name: 'Conta ativada' })).toHaveCount(0)
  await page.getByRole('link', { name: '← Voltar ao login' }).click()
  await expect(page).toHaveURL(/login/)
  await expectNoPersistence(page)
})

test('login preserva mostrar/ocultar senha e checkbox', async ({ page }) => {
  await page.goto('/login')
  await page.getByLabel('Senha', { exact: true }).fill('Teste1234')
  await page.getByRole('button', { name: 'Mostrar senha' }).click()
  await expect(page.getByLabel('Senha', { exact: true })).toHaveAttribute('type', 'text')
  await page.getByRole('button', { name: 'Ocultar senha' }).click()
  await expect(page.getByLabel('Senha', { exact: true })).toHaveAttribute('type', 'password')
  await page.getByLabel('Lembrar de mim').check()
  await expect(page.getByLabel('Lembrar de mim')).toBeChecked()
})

const routes = ['/login', '/forgot-password', '/verify-code', '/reset-password', '/password-changed', '/first-access', '/activation-complete', '/auth/loading']
for (const width of [1600, 1366, 1024, 768, 390]) {
  test(`rotas, assets, console e ausência de overflow em ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await freezeTime(page)
    const errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    page.on('console', message => { if (['error', 'warning'].includes(message.type())) errors.push(message.text()) })
    page.on('response', response => { if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`) })
    for (const route of routes) {
      await page.goto(route)
      await page.evaluate(() => document.fonts.ready)
      await expect(page.locator('main')).toBeVisible()
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
      await expect.poll(() => page.locator('img').evaluateAll(images => images.every(img => img instanceof HTMLImageElement && img.complete && img.naturalWidth > 0))).toBe(true)
      const bounds = await page.locator('input, button, .state-panel, .auth-step-header').evaluateAll(elements => elements.map(element => {
        const { left, right } = element.getBoundingClientRect()
        return { left, right }
      }))
      for (const boundsItem of bounds) {
        expect(boundsItem.left).toBeGreaterThanOrEqual(0)
        expect(boundsItem.right).toBeLessThanOrEqual(width)
      }
    }
    expect(errors).toEqual([])
  })
}
