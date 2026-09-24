import { expect } from '@playwright/test'
import type { Page } from '@playwright/test'

type Role = 'SHIPPER' | 'CARRIER' | 'ADMIN'
const subjects: Record<Role, string> = {
  SHIPPER: '11111111-1111-4111-8111-111111111111',
  CARRIER: '22222222-2222-4222-8222-222222222222',
  ADMIN: '33333333-3333-4333-8333-333333333333',
}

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

export async function mockAuth(page: Page, role: Role, options: { invalid?: boolean; denied?: 'missing' | 'inactive'; delay?: number } = {}) {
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

export async function login(page: Page, role: Role, remember = false, carrierButton = false) {
  await page.goto('/login')
  await page.getByLabel('E-mail', { exact: true }).fill(`${role.toLowerCase()}@example.test`)
  await page.getByLabel('Senha', { exact: true }).fill('Only-test-password123')
  if (remember) await page.getByLabel('Lembrar de mim').check()
  await page.getByRole('button', { name: carrierButton ? 'Acessar como transportadora' : 'Entrar', exact: !carrierButton }).click()
}

