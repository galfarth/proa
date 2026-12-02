import { test, expect } from '@playwright/test'
import { login, mockAuth } from './auth-fixtures'
import { mockQuotation } from './quotation-fixtures'
import { mockMasterData } from './master-data-fixtures'

test('Empresa CARRIER: confirmação, persistência e revisão responsiva', async ({ page }) => {
  await mockAuth(page, 'CARRIER'); await mockQuotation(page, 'CARRIER'); await mockMasterData(page)
  page.on('request', req => { if (new URL(req.url()).pathname === '/api/v1/vehicle-types') { const params = new URL(req.url()).searchParams; expect(params.has('is_active')).toBe(false); expect(params.get('active')).toBe('true') } })
  let details = { city: 'Santos', state: 'SP', contact_name: '', coverage_states: ['SP'] }
  await page.route('**/api/v1/companies/*', route => route.fulfill({ json: { id: 'company', legal_name: 'Transportadora de teste', trade_name: 'Transportadora de teste', tax_id: null, company_type: 'CARRIER', is_active: true, details, branches: [], vehicle_types: [] } }))
  await page.route('**/api/v1/companies/*/details', async route => { details = route.request().postDataJSON(); await route.fulfill({ json: { details } }) })
  await login(page, 'CARRIER', true); await expect(page).toHaveURL(/\/carrier$/)
  await page.goto('/carrier/company'); await page.getByLabel('Contato', { exact: true }).fill('Contato operacional')
  // Coverage is picked by UF/region, never typed as free text.
  await expect(page.getByRole('checkbox', { name: 'SP', exact: true })).toBeChecked()
  await page.getByRole('button', { name: 'Sul', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Sul', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByText('4 de 27 UFs')).toBeVisible()
  await page.getByRole('button', { name: 'Revisar alterações' }).click()
  await expect(page.getByRole('alertdialog')).toContainText('Atualizar dados da empresa')
  await page.getByRole('alertdialog').getByRole('button', { name: 'Salvar alterações' }).click()
  await expect(page.getByText('Cadastro atualizado.')).toBeVisible()
  await page.reload(); await expect(page.getByLabel('Contato', { exact: true })).toHaveValue('Contato operacional')
  expect([...details.coverage_states].sort()).toEqual(['PR', 'RS', 'SC', 'SP'])
  await expect(page.getByRole('checkbox', { name: 'RS', exact: true })).toBeChecked()
  for (const width of [1600, 1366, 1024, 768]) {
    await page.setViewportSize({ width, height: 1000 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await page.screenshot({ path: `../docs/validation/administration/company-${width}.png`, fullPage: true })
  }
})

test('Admin: salvar vínculo preserva alterações do usuário', async ({ page }) => {
  await mockAuth(page, 'ADMIN'); await mockMasterData(page)
  await page.route('**/api/v1/admin/users?**', route => route.fulfill({ json: { items: [{ id: 'user', display_name: 'Operador', email: 'operador@example.test', profile_type: 'CARRIER', is_active: true }], total: 1 } }))
  await page.route('**/api/v1/admin/companies', route => route.fulfill({ json: { items: [{ id: 'company', trade_name: 'Transportadora', company_type: 'CARRIER' }], total: 1 } }))
  await page.route('**/api/v1/companies/company', route => route.fulfill({ json: { branches: [] } }))
  await page.route('**/api/v1/admin/users/user/memberships', route => route.fulfill({ json: [] }))
  await login(page, 'ADMIN', true); await expect(page).toHaveURL(/\/admin$/)
  await page.goto('/admin/users'); await page.getByRole('button', { name: 'Editar usuário' }).click()
  await page.getByLabel('Nome completo').fill('Nome ainda não salvo')
  await page.getByLabel('Empresa do vínculo').selectOption('company')
  await page.getByRole('button', { name: 'Revisar vínculo' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Confirmar vínculo' }).click()
  await expect(page.getByRole('alertdialog')).toHaveCount(0)
  await page.getByRole('button', { name: 'Voltar', exact: true }).click()
  await expect(page.getByRole('alertdialog')).toContainText('Sair sem salvar?')
  await page.getByRole('alertdialog').getByRole('button', { name: 'Continuar editando', exact: true }).click()
  await expect(page.getByLabel('Nome completo')).toHaveValue('Nome ainda não salvo')
  await page.setViewportSize({ width: 1600, height: 1000 })
  await page.screenshot({ path: '../docs/validation/administration/users-1600.png', fullPage: true })
})

test('Admin: resumo real da API, distribuição e responsividade', async ({page})=>{
 await mockAuth(page,'ADMIN');await mockMasterData(page)
 await page.route('**/api/v1/admin/users?**',r=>r.fulfill({json:{items:[],total:0}}))
 await page.route('**/api/v1/admin/analytics',r=>r.fulfill({json:{companies:{active:7,inactive:2},users:{active:12,inactive:3},profiles:{ADMIN:1,CARRIER:8,SHIPPER:6},recorded_events:{Company:4},event_period_days:30,limitations:['Eventos não representam acessos.']}}))
 await login(page,'ADMIN',true);await expect(page).toHaveURL('/admin')
 await page.goto('/admin/users')
 await expect(page.getByRole('region',{name:'Resumo administrativo'})).toContainText('Empresas ativas')
 await page.getByText('Perfis e eventos registrados',{exact:true}).click()
 await expect(page.getByText('Eventos não representam acessos.',{exact:true})).toBeVisible()
 for(const width of [1600,1366,1024,768]){
  await page.setViewportSize({width,height:1000})
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true)
  await page.screenshot({path:`../docs/validation/analytics/admin-${width}.png`,fullPage:true})
 }
})
