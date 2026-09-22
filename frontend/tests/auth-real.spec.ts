import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'

type Role = 'SHIPPER' | 'CARRIER' | 'ADMIN'
const subjects: Record<Role, string> = {
  SHIPPER: '11111111-1111-4111-8111-111111111111',
  CARRIER: '22222222-2222-4222-8222-222222222222',
  ADMIN: '33333333-3333-4333-8333-333333333333',
}
const destinations = { SHIPPER: '/app', CARRIER: '/carrier', ADMIN: '/admin' }

function fixtureSession(role: Role) {
  const now = Math.floor(Date.now() / 1000)
  // Unsigned synthetic tokens only in intercepted HTTP tests, never a live credential.
  const token = `${btoa(JSON.stringify({ alg: 'none', typ: 'JWT' }))}.${btoa(JSON.stringify({ sub: subjects[role], exp: now + 3600, iat: now, role: 'authenticated' }))}.test`
  return {
    access_token: token, refresh_token: 'test-refresh-token', token_type: 'bearer',
    expires_in: 3600, expires_at: now + 3600,
    user: {
      id: subjects[role], email: `${role.toLowerCase()}@example.test`, aud: 'authenticated',
      role: 'authenticated', app_metadata: {}, user_metadata: { profile_type: 'ADMIN' },
      created_at: '2026-01-01T00:00:00Z',
    },
  }
}

async function mockAuth(page: Page, role: Role, options: { invalid?: boolean; denied?: 'missing' | 'inactive'; delay?: number } = {}) {
  const session = fixtureSession(role)
  await page.route('**/auth/v1/**', async route => {
    const url = new URL(route.request().url())
    if (url.pathname.endsWith('/token')) {
      if (options.delay) await new Promise(resolve => setTimeout(resolve, options.delay))
      await route.fulfill({ status: options.invalid ? 400 : 200, json: options.invalid ? { code: 'invalid_credentials', msg: 'Invalid login credentials' } : session })
    } else if (url.pathname.endsWith('/logout')) {
      await route.fulfill({ status: 204 })
    } else if (url.pathname.endsWith('/user')) {
      await route.fulfill({ status: 200, json: session.user })
    } else await route.abort()
  })
  await page.route('**/api/v1/auth/me', async route => {
    expect(route.request().headers().authorization).toBe(`Bearer ${session.access_token}`)
    await route.fulfill({ status: options.denied ? 403 : 200, json: options.denied
      ? { detail: options.denied === 'inactive' ? 'Usuário inativo.' : 'Usuário sem perfil.' }
      : { id: subjects[role], auth_user_id: subjects[role], display_name: `Teste ${role}`, email: session.user.email, profile_type: role, is_active: true } })
  })
}

async function login(page: Page, role: Role, remember = false, carrierButton = false) {
  await page.goto('/login')
  await page.getByLabel('E-mail', { exact: true }).fill(`${role.toLowerCase()}@example.test`)
  await page.getByLabel('Senha', { exact: true }).fill('Only-test-password123')
  if (remember) await page.getByLabel('Lembrar de mim').check()
  await page.getByRole('button', { name: carrierButton ? 'Acessar como transportadora' : 'Entrar', exact: !carrierButton }).click()
}

for (const role of ['SHIPPER', 'CARRIER', 'ADMIN'] as const) {
  test(`${role}: login, F5, isolamento de rota e logout`, async ({ page }) => {
    await mockAuth(page, role)
    await login(page, role, true, role === 'CARRIER')
    await expect(page).toHaveURL(new RegExp(`${destinations[role]}$`))
    await expect(page.getByText(`Teste ${role}`, { exact: true })).toBeVisible()
    await page.reload()
    await expect(page.getByText(`Teste ${role}`, { exact: true })).toBeVisible()
    await page.goto(role === 'CARRIER' ? '/app' : '/carrier')
    await expect(page).toHaveURL(new RegExp(`${destinations[role]}$`))
    const storage = await page.evaluate(() => ({ local: Object.values(localStorage), session: Object.values(sessionStorage) }))
    expect(storage.local.some(value => value.includes('test-refresh-token'))).toBe(true)
    expect(JSON.stringify(storage)).not.toContain('Only-test-password123')
    await page.getByRole('button', { name: 'Sair', exact: true }).click()
    await expect(page).toHaveURL(/\/login$/)
    await page.reload()
    await page.goto(destinations[role])
    await expect(page).toHaveURL(/\/login$/)
    expect(await page.evaluate(() => [...Object.values(localStorage), ...Object.values(sessionStorage)].some(value => value.includes('test-refresh-token')))).toBe(false)
  })
}

test('sem Lembrar de mim: sessão sobrevive ao F5 somente no armazenamento da aba', async ({ page }) => {
  await mockAuth(page, 'SHIPPER')
  await login(page, 'SHIPPER')
  await expect(page).toHaveURL(/\/app$/)
  await page.reload()
  await expect(page).toHaveURL(/\/app$/)
  expect(await page.evaluate(() => Object.values(localStorage).some(value => value.includes('test-refresh-token')))).toBe(false)
  expect(await page.evaluate(() => Object.values(sessionStorage).some(value => value.includes('test-refresh-token')))).toBe(true)
})

test('login inválido mostra erro, sem acesso protegido', async ({ page }) => {
  await mockAuth(page, 'SHIPPER', { invalid: true })
  await login(page, 'SHIPPER')
  await expect(page).toHaveURL(/\/login$/)
  await expect(page.getByRole('status')).toContainText('Não foi possível entrar')
  await page.goto('/app')
  await expect(page).toHaveURL(/\/login$/)
})

for (const denied of ['missing', 'inactive'] as const) {
  test(`perfil ${denied}: sessão Supabase não concede acesso`, async ({ page }) => {
    await mockAuth(page, 'SHIPPER', { denied })
    await login(page, 'SHIPPER')
    await expect(page).toHaveURL(/\/login$/)
    await expect(page.getByRole('status')).toContainText('sem perfil de acesso ou está inativo')
    await page.goto('/app')
    await expect(page).toHaveURL(/\/login$/)
    await expect(page.getByRole('heading', { name: /Perfil autenticado/ })).toHaveCount(0)
  })
}

test('loading acompanha a autenticação em andamento, sem delay artificial', async ({ page }) => {
  await mockAuth(page, 'SHIPPER', { delay: 700 })
  await login(page, 'SHIPPER')
  await expect(page).toHaveURL(/\/auth\/loading$/)
  await expect(page.getByRole('heading', { name: 'Preparando seu ambiente' })).toBeVisible()
  await expect(page.getByText(/Demonstração local/)).toHaveCount(0)
  await expect(page).toHaveURL(/\/app$/)
})

test('visitante não acessa nenhum perfil', async ({ page }) => {
  await mockAuth(page, 'SHIPPER')
  for (const path of ['/app', '/carrier', '/admin']) {
    await page.goto(path)
    await expect(page).toHaveURL(/\/login$/)
  }
})

test('falha na API não libera perfil nem usa metadata como autorização', async ({ page }) => {
  await mockAuth(page, 'SHIPPER')
  await page.route('**/api/v1/auth/me', route => route.fulfill({ status: 503, json: { detail: 'Indisponível' } }))
  await login(page, 'SHIPPER')
  await expect(page).toHaveURL(/\/login$/)
  await expect(page.getByRole('status')).toContainText('Não foi possível consultar seu perfil')
})
