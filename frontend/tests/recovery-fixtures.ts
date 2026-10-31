import { expect } from '@playwright/test'
import type { Page } from '@playwright/test'

export function recoverySession() {
  const now = Math.floor(Date.now() / 1000)
  const id = '77777777-7777-4777-8777-777777777777'
  const user = { id, email: 'teste@example.com', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' }
  const token = `${btoa(JSON.stringify({ alg: 'none', typ: 'JWT' }))}.${btoa(JSON.stringify({ sub: id, exp: now + 3600, iat: now, role: 'authenticated' }))}.fixture`
  return { access_token: token, refresh_token: 'synthetic-recovery-refresh', token_type: 'bearer', expires_in: 3600, expires_at: now + 3600, user }
}

export async function mockRecovery(page: Page, options: { recoverStatus?: number; updateStatus?: number } = {}) {
  const calls = { recover: 0, verify: 0, update: 0, exchange: 0, redirect: '', logout: 0 }
  const session = recoverySession()
  await page.route('**/auth/v1/**', async route => {
    const request = route.request(), url = new URL(request.url())
    if (url.pathname.endsWith('/recover')) {
      calls.recover++
      calls.redirect = url.searchParams.get('redirect_to') ?? ''
      expect(request.postDataJSON().email).toBe('teste@example.com')
      expect(request.postDataJSON().code_challenge).toBeTruthy()
      expect(request.postDataJSON().code_challenge_method).toBe('s256')
      await route.fulfill({ status: options.recoverStatus ?? 200, json: options.recoverStatus ? { msg: 'Rate limit reached' } : {} })
    } else if (url.pathname.endsWith('/verify')) {
      calls.verify++
      const body = request.postDataJSON()
      expect(body.type).toBe('recovery')
      const valid = body.token === '654321' || body.token_hash === 'valid-recovery-hash'
      await route.fulfill({ status: valid ? 200 : 403, json: valid ? session : { code: 'otp_expired', msg: 'Token expired or invalid' } })
    } else if (url.pathname.endsWith('/token') && url.searchParams.get('grant_type') === 'pkce') {
      calls.exchange++
      expect(request.postDataJSON().auth_code).toBe('valid-pkce-code')
      expect(request.postDataJSON().code_verifier.length).toBeGreaterThan(20)
      await route.fulfill({ json: session })
    } else if (url.pathname.endsWith('/user')) {
      expect(request.headers().authorization).toBe(`Bearer ${session.access_token}`)
      if (request.method() === 'PUT') {
        calls.update++
        expect(request.postDataJSON().password).toBe('Teste1234')
      }
      const failure = request.method() === 'PUT' ? options.updateStatus : undefined
      await route.fulfill({ status: failure ?? 200, json: failure ? { msg: 'Password change rejected' } : session.user })
    } else if (url.pathname.endsWith('/logout')) {
      calls.logout++
      await route.fulfill({ status: 204 })
    } else await route.abort()
  })
  return calls
}

export async function beginRecovery(page: Page) {
  await page.goto('/forgot-password')
  await page.getByLabel('E-mail *', { exact: true }).fill('teste@example.com')
  await page.getByRole('button', { name: 'Enviar código' }).click()
  await expect(page).toHaveURL(/\/verify-code$/)
}

export async function verifyRecovery(page: Page) {
  await page.getByLabel('Dígito 1 de 6').fill('654321')
  await page.getByRole('button', { name: 'Validar código', exact: true }).click()
  await expect(page).toHaveURL(/\/reset-password$/)
  await expect(page.getByRole('button', { name: 'Salvar nova senha' })).toBeEnabled()
}
