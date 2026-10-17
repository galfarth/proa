import { test, expect } from '@playwright/test'
import { login, mockAuth } from './auth-fixtures'

test('Admin revisa convite, preserva escopo e permite revogar', async ({ page }) => {
  await mockAuth(page, 'ADMIN')
  await page.route('**/api/v1/admin/users?**', r => r.fulfill({ json: {items: [], total: 0} }))
  await page.route('**/api/v1/admin/analytics', r => r.fulfill({json:{companies:{active:1,inactive:0},users:{active:1,inactive:0},profiles:{ADMIN:1},recorded_events:{},event_period_days:30,limitations:[]}}))
  const company = {id:'company', trade_name:'Empresa de teste', company_type:'CARRIER', is_active:true, branches:[{id:'branch',name:'Filial de teste',is_active:true}]}
  await page.route('**/api/v1/admin/companies?**', r => r.fulfill({json:{items:[company]}}))
  await page.route('**/api/v1/companies/company', r => r.fulfill({json:company}))
  let state = 'SENT', sent = false
  await page.route('**/api/v1/admin/invitations**', async r => {
    if (r.request().method() === 'POST') {
      if (r.request().url().endsWith('/revoke')) state = 'REVOKED'
      else { expect(r.request().postDataJSON()).toEqual({email:'invite@example.test',display_name:'Novo operador',company_id:'company',branch_id:'branch',profile_type:'CARRIER'}); sent = true }
      await r.fulfill({json:{id:'invite'}})
    } else await r.fulfill({json:{items:sent ? [{id:'invite',email:'invite@example.test',display_name:'Novo operador',status:state,expires_at:'2099-01-01'}] : [],total:sent ? 1 : 0}})
  })
  await login(page,'ADMIN',true); await expect(page).toHaveURL('/admin')
  await page.goto('/admin/users'); await page.getByRole('button',{name:'Novo usuário'}).click()
  await page.getByLabel('Nome completo').fill('Novo operador')
  await page.getByLabel('E-mail do convite').fill('invite@example.test')
  await page.getByLabel('Empresa autorizada').selectOption('company')
  await page.getByLabel('Filial autorizada').selectOption('branch')
  await page.getByRole('button',{name:'Revisar convite'}).click()
  await expect(page.getByRole('alertdialog')).toContainText('Filial selecionada')
  expect(sent).toBe(false)
  await page.getByRole('alertdialog').getByRole('button',{name:'Enviar convite'}).click()
  await expect(page.getByRole('cell',{name:'Enviado',exact:true})).toBeVisible()
  await page.getByRole('button',{name:'Revogar',exact:true}).click()
  await page.getByRole('alertdialog').getByRole('button',{name:'Revogar',exact:true}).click()
  await expect(page.getByRole('cell',{name:'Revogado'})).toBeVisible()
  for (const width of [1600,1366,1024,768]) {
    await page.setViewportSize({width,height:1000})
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await page.screenshot({path:`../docs/validation/invitations/users-${width}.png`,fullPage:true})
  }
})

test('Aceitação só apresenta sucesso após persistir pela API', async ({page}) => {
  await mockAuth(page,'CARRIER')
  await login(page,'CARRIER',true); await expect(page).toHaveURL('/carrier')
  let accepted = false
  await page.route('**/api/v1/auth/invitations/invite', r => r.fulfill({json:{display_name:'Novo usuário',profile_type:'CARRIER'}}))
  await page.route('**/api/v1/auth/invitations/invite/accept', async r => { accepted = true;await r.fulfill({json:{status:'ACCEPTED'}}) })
  await page.goto('/first-access?invitation_id=invite')
  await expect(page.getByRole('button',{name:'Ativar conta'})).toBeEnabled()
  await page.getByLabel('Nova senha *',{exact:true}).fill('ApenasTeste123')
  await page.getByLabel('Confirmar senha *',{exact:true}).fill('ApenasTeste123')
  await page.screenshot({path:'../docs/validation/invitations/first-access.png',fullPage:true})
  await page.getByRole('button',{name:'Ativar conta'}).click()
  await expect(page.getByRole('heading',{name:'Conta ativada'})).toBeVisible()
  expect(accepted).toBe(true)
  await expect(page.getByText(/Demonstração local/)).toHaveCount(0)
})
