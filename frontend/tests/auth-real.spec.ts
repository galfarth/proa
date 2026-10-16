import { expect, test } from '@playwright/test'

import { login, mockAuth } from './auth-fixtures'
import { mockQuotation } from './quotation-fixtures'
const destinations = { SHIPPER: '/app', CARRIER: '/carrier', ADMIN: '/admin' }

for (const role of ['SHIPPER', 'CARRIER', 'ADMIN'] as const) {
  test(`${role}: login, F5, isolamento de rota e logout`, async ({ page }) => {
    await mockAuth(page, role)
    await login(page, role, true, role === 'CARRIER')
    await expect(page).toHaveURL(new RegExp(`${destinations[role]}$`))
    await expect(page.getByText(`Teste ${role}`, { exact: true }).first()).toBeVisible()
    await page.reload()
    await expect(page.getByText(`Teste ${role}`, { exact: true }).first()).toBeVisible()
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
    await expect(page.locator('.dashboard')).toHaveCount(0)
  })
}

test('loading acompanha a autenticação em andamento, sem delay artificial', async ({ page }) => {
  await mockAuth(page, 'SHIPPER', { delay: 700 })
  await login(page, 'SHIPPER')
  await expect(page).toHaveURL(/\/auth\/loading$/)
  await expect(page.getByRole('heading', { name: 'Preparando seu ambiente' })).toBeVisible()
  await expect(page.locator('.auth-layout .auth-hero')).toBeVisible()
  await expect(page.locator('.proa-loading[aria-busy=true]')).toBeVisible()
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

test('sessão repetida preserva formulário e não refaz autorização já concluída',async({page})=>{
 await mockAuth(page,'SHIPPER');await mockQuotation(page,'SHIPPER')
 await login(page,'SHIPPER',true);await expect(page).toHaveURL('/app')
 await page.goto('/app/demands/new')
 await expect(page.getByRole('heading',{name:'Nova demanda',exact:true})).toBeVisible()
 let profileRequests=0
 page.on('request',request=>{if(request.url().endsWith('/api/v1/auth/me'))profileRequests++})
 await page.evaluate(async()=>{
  // A real SDK refresh publishes a session event. The fixture returns the same
  // token, reproducing duplicate SIGNED_IN/TOKEN_REFRESHED without private APIs.
  const path='/src/services/supabase.ts'
  const {supabase}=await import(path)
  await supabase.auth.refreshSession()
 })
 await expect(page).toHaveURL('/app/demands/new')
 expect(profileRequests).toBe(0)
})

test('falha transitória de perfil permite repetir sem redigitar senha',async({page})=>{
 await mockAuth(page,'SHIPPER')
 let unavailable=true
 await page.route('**/api/v1/auth/me',route=>unavailable?route.fulfill({status:503,json:{detail:'Indisponível'}}):route.fallback())
 await login(page,'SHIPPER',true)
 await expect(page.getByRole('button',{name:'Tentar consultar perfil novamente'})).toBeVisible()
 await expect(page).toHaveURL('/login')
 unavailable=false
 await page.getByRole('button',{name:'Tentar consultar perfil novamente'}).click()
 await expect(page).toHaveURL('/app')
})
